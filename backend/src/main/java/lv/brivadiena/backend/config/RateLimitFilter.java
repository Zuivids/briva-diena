package lv.brivadiena.backend.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.Map;

/**
 * Limits requests per client IP to the endpoints anyone can call without logging in:
 * admin login (password guessing, MFA code guessing) and the public forms (spam).
 *
 * The client IP is request.getRemoteAddr(). Behind Nginx this is only the visitor's address when
 * server.forward-headers-strategy=native is set (setup-production.sh sets it); otherwise every
 * visitor would share Nginx's address and its limit.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private record Limit(int requests, Duration period) {}

    private static final Map<String, Limit> POST_LIMITS = Map.of(
            "/api/admin/login", new Limit(10, Duration.ofMinutes(1)),
            "/api/admin/login/verify-mfa", new Limit(10, Duration.ofMinutes(1)),
            "/api/contact", new Limit(5, Duration.ofHours(1)),
            "/api/registrations", new Limit(10, Duration.ofHours(1)),
            "/api/newsletter-signups", new Limit(10, Duration.ofHours(1)));

    private final RateLimiter rateLimiter;

    public RateLimitFilter(RateLimiter rateLimiter) {
        this.rateLimiter = rateLimiter;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Limit limit = "POST".equals(request.getMethod()) ? POST_LIMITS.get(normalizedPath(request)) : null;
        if (limit != null) {
            String key = "ip:" + normalizedPath(request) + ":" + request.getRemoteAddr();
            long retryAfter = rateLimiter.tryAcquire(key, limit.requests(), limit.period());
            if (retryAfter > 0) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setHeader("Retry-After", Long.toString(retryAfter));
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("{\"error\":\"Too many requests, please try again later\"}");
                return;
            }
        }
        chain.doFilter(request, response);
    }

    private static String normalizedPath(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return path.endsWith("/") && path.length() > 1 ? path.substring(0, path.length() - 1) : path;
    }
}
