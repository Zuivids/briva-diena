#!/bin/bash

# Production startup script for AWS EC2
# This sets up systemd services for production deployment

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Load secrets from backend/.env (never committed to git)
if [ -f "$SCRIPT_DIR/backend/.env" ]; then
  set -a
  source "$SCRIPT_DIR/backend/.env"
  set +a
fi

# Require these to be set — no hardcoded defaults
: "${DB_USER:?DB_USER is not set. Add it to backend/.env}"
: "${DB_PASSWORD:?DB_PASSWORD is not set. Add it to backend/.env}"
: "${DB_ROOT_PASSWORD:?DB_ROOT_PASSWORD is not set. Add it to backend/.env}"
: "${APP_ENCRYPTION_KEY:?APP_ENCRYPTION_KEY is not set. Add it to backend/.env — this key encrypts registration PII (personal ID / passport numbers); losing it makes existing encrypted data permanently unreadable, so it must never fall back to a default.}"
: "${APP_JWT_SECRET:?APP_JWT_SECRET is not set. Add it to backend/.env — it signs admin login tokens; make it with: openssl rand -base64 48}"

# DB is the local Docker container
DB_HOST="localhost"
DB_PORT="3307"
DB_NAME="${DB_NAME:-briva_diena}"

# Cloudflare runs in Full (strict), so Nginx needs the Origin certificate (Cloudflare: SSL/TLS > Origin Server)
for f in /etc/ssl/cloudflare/brivadiena.pem /etc/ssl/cloudflare/brivadiena.key; do
    if ! sudo test -s "$f"; then
        echo "[ERROR] Missing $f. Create a Cloudflare Origin certificate and save it there first."
        exit 1
    fi
done

echo ""
echo "============================================"
echo "  Setting up production environment"
echo "============================================"
echo ""

# 1. Create application.yaml for backend
echo "Creating application configuration..."
cat > "$SCRIPT_DIR/backend/src/main/resources/application.yaml" << EOF
spring:
  datasource:
    url: jdbc:mariadb://$DB_HOST:$DB_PORT/$DB_NAME
    username: $DB_USER
    password: $DB_PASSWORD
  jpa:
    hibernate:
      ddl-auto: none
  flyway:
    enabled: true
    locations: classpath:db/migration
  servlet:
    multipart:
      max-file-size: 50MB
      max-request-size: 50MB

server:
  port: 8080
  # Take the visitor's IP from Nginx's X-Forwarded-For (trusted only from local/private addresses),
  # so the per-IP rate limits apply to each visitor instead of to Nginx
  forward-headers-strategy: native

app:
  uploads-path: \${APP_UPLOADS_PATH:./uploads}
  images-path: \${APP_IMAGES_PATH:./images}
EOF
echo "[OK] Application configuration created"

# 2. Build backend
echo ""
echo "Building backend..."
cd "$SCRIPT_DIR/backend"
chmod +x mvnw
./mvnw clean package -DskipTests

if [ $? -ne 0 ]; then
    echo "[ERROR] Backend build failed"
    exit 1
fi
echo "[OK] Backend built successfully"

# 3. Build frontend
# Note: this first build runs before the backend service has ever started, so
# the sitemap generation step (scripts/generate-seo-build-files.mjs) can't
# reach /api/trips yet — the sitemap will just be missing trip URLs until you
# run deploy.sh once the backend is up. Trip pages themselves are unaffected:
# they're server-rendered on demand by the frontend Node service (step 6),
# which always calls the live API at request time.
echo ""
echo "Building frontend..."
cd "$SCRIPT_DIR/frontend"
npm install
npm run build

if [ $? -ne 0 ]; then
    echo "[ERROR] Frontend build failed"
    exit 1
fi
echo "[OK] Frontend built successfully"

# 4. Create directories for app
echo ""
echo "Creating application directories..."
sudo mkdir -p /var/uploads
sudo mkdir -p /var/images
sudo chown ubuntu:ubuntu /var/uploads /var/images
echo "[OK] Directories created"

# 5. Create systemd service for backend
echo ""
echo "Creating systemd service for backend..."
sudo tee /etc/systemd/system/briva-diena-backend.service > /dev/null << EOF
[Unit]
Description=Brīva Diena Backend
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=$SCRIPT_DIR/backend
# systemd does not expand shell globs in ExecStart, so "java -jar target/backend-*.jar"
# would fail with "Unable to access jarfile" — the wildcard has to be expanded by a shell.
ExecStart=/bin/bash -c 'exec /usr/bin/java -jar target/backend-*.jar'
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal

Environment="SPRING_DATASOURCE_URL=jdbc:mariadb://$DB_HOST:$DB_PORT/$DB_NAME"
Environment="SPRING_DATASOURCE_USERNAME=$DB_USER"
Environment="SPRING_DATASOURCE_PASSWORD=$DB_PASSWORD"
Environment="APP_UPLOADS_PATH=/var/uploads"
Environment="APP_IMAGES_PATH=/var/images"
Environment="APP_ENCRYPTION_KEY=$APP_ENCRYPTION_KEY"
Environment="APP_JWT_SECRET=$APP_JWT_SECRET"
Environment="SERVER_FORWARD_HEADERS_STRATEGY=native"
# Google reviews from the Business Profile (optional; see backend/GOOGLE_REVIEWS_SETUP.md).
# While these are empty the site shows the Elfsight widget.
Environment="APP_GOOGLE_BUSINESS_CLIENT_ID=${APP_GOOGLE_BUSINESS_CLIENT_ID:-}"
Environment="APP_GOOGLE_BUSINESS_CLIENT_SECRET=${APP_GOOGLE_BUSINESS_CLIENT_SECRET:-}"
Environment="APP_GOOGLE_BUSINESS_REFRESH_TOKEN=${APP_GOOGLE_BUSINESS_REFRESH_TOKEN:-}"
Environment="APP_GOOGLE_BUSINESS_ACCOUNT_ID=${APP_GOOGLE_BUSINESS_ACCOUNT_ID:-}"
Environment="APP_GOOGLE_BUSINESS_LOCATION_ID=${APP_GOOGLE_BUSINESS_LOCATION_ID:-}"

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
echo "[OK] Backend service created"

# 6. Create systemd service for frontend (Angular SSR, renders on demand and
# caches each page for SSR_CACHE_TTL_MS — see frontend/server.ts)
echo ""
echo "Creating systemd service for frontend..."
sudo tee /etc/systemd/system/briva-diena-frontend.service > /dev/null << EOF
[Unit]
Description=Brīva Diena Frontend (SSR)
After=network.target briva-diena-backend.service

[Service]
Type=simple
User=ubuntu
WorkingDirectory=$SCRIPT_DIR/frontend
ExecStart=/usr/bin/node dist/frontend/server/server.mjs
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal

Environment="PORT=4000"
Environment="API_BASE_URL=http://localhost:8080"

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
echo "[OK] Frontend service created"

# 7. Create Nginx configuration
echo ""
echo "Creating Nginx reverse proxy configuration..."
sudo tee /etc/nginx/sites-available/briva-diena > /dev/null << 'NGX_EOF'
server {
    listen 80 default_server;
    listen 443 ssl default_server;
    ssl_certificate /etc/ssl/cloudflare/brivadiena.pem;
    ssl_certificate_key /etc/ssl/cloudflare/brivadiena.key;
    server_name _;

    client_max_body_size 50m;

    # Frontend (Angular SSR service, port 4000 — see briva-diena-frontend.service)
    location / {
        proxy_pass http://localhost:4000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:8080/api;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 50m;
    }

    # Trip images (served from /var/images via Spring Boot)
    location /images {
        proxy_pass http://localhost:8080/images;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Uploads
    location /uploads {
        alias /var/uploads;
    }
}
NGX_EOF

# Enable site
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sf /etc/nginx/sites-available/briva-diena /etc/nginx/sites-enabled/

# Test Nginx config
sudo nginx -t
if [ $? -eq 0 ]; then
    echo "[OK] Nginx configured"
else
    echo "[ERROR] Nginx configuration test failed"
    exit 1
fi

# 8. Summary
echo ""
echo "============================================"
echo "  Setup complete!"
echo "============================================"
echo ""
echo "Next steps:"
echo "1. Start backend and frontend services:"
echo "   sudo systemctl start briva-diena-backend"
echo "   sudo systemctl enable briva-diena-backend"
echo "   sudo systemctl start briva-diena-frontend"
echo "   sudo systemctl enable briva-diena-frontend"
echo ""
echo "2. Start Nginx:"
echo "   sudo systemctl start nginx"
echo "   sudo systemctl enable nginx"
echo ""
echo "3. Check status:"
echo "   sudo systemctl status briva-diena-backend"
echo "   sudo systemctl status briva-diena-frontend"
echo "   systemctl status nginx"
echo ""
echo "4. View logs:"
echo "   sudo journalctl -u briva-diena-backend -f"
echo "   sudo journalctl -u briva-diena-frontend -f"
echo "   sudo tail -f /var/log/nginx/error.log"
echo ""
