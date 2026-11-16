package lv.brivadiena.backend.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.CacheControlHeadersWriter;
import org.springframework.security.web.header.writers.DelegatingRequestMatcherHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthFilter jwtAuthFilter;

    @Autowired
    private RateLimitFilter rateLimitFilter;

    /** Public read endpoints (trips browsing and page content). */
    private static final String[] PUBLIC_GET_PATHS = {
            "/api/trips/**", "/api/landing-page", "/api/trips-count", "/api/about-images/**",
            "/api/hero-image", "/api/faq", "/api/instagram-posts/**", "/api/site-content/**",
            "/api/future-trips-card", "/api/future-trip-topics/**", "/api/google-reviews",
            "/api/google-reviews/display"};

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        PathPatternRequestMatcher.Builder paths = PathPatternRequestMatcher.withDefaults();
        RequestMatcher publicReads = new OrRequestMatcher(Arrays.stream(PUBLIC_GET_PATHS)
                .map(path -> (RequestMatcher) paths.matcher(HttpMethod.GET, path))
                .toList());

        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Public reads must not say no-store/no-cache/private: Angular's SSR transfer cache skips
                // such responses, and the browser would then fetch everything again during hydration
                // (see frontend server-api.backend.ts). "max-age=0, must-revalidate" still means a browser
                // re-checks every time. Every other response keeps Spring's default no-store headers.
                .headers(headers -> headers
                        .cacheControl(cache -> cache.disable())
                        .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(
                                new NegatedRequestMatcher(publicReads), new CacheControlHeadersWriter()))
                        .addHeaderWriter(new DelegatingRequestMatcherHeaderWriter(
                                publicReads, new StaticHeadersWriter("Cache-Control", "max-age=0, must-revalidate"))))
                .authorizeHttpRequests(auth -> auth
                        // Public auth endpoints
                        .requestMatchers(HttpMethod.POST, "/api/admin/login", "/api/admin/login/verify-mfa").permitAll()
                        .requestMatchers(publicReads).permitAll()
                        // Customers submitting their own registration — public
                        .requestMatchers(HttpMethod.POST, "/api/registrations").permitAll()
                        // Contact form — public
                        .requestMatchers(HttpMethod.POST, "/api/contact").permitAll()
                        // Future trips newsletter signup — public (list stays admin-only)
                        .requestMatchers(HttpMethod.POST, "/api/newsletter-signups").permitAll()
                        // Static file serving
                        .requestMatchers("/uploads/**", "/images/**").permitAll()
                        // Everything else requires a valid JWT
                        .anyRequest().authenticated())
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    /**
     * Prevents Spring Boot from auto-generating an in-memory user.
     * Authentication is handled via JWT — this service is never actually called.
     */
    @Bean
    public UserDetailsService userDetailsService() {
        return username -> {
            throw new UsernameNotFoundException("JWT authentication only");
        };
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(List.of(
                "http://localhost:4200",
                "https://brivadiena.lv",
                "https://www.brivadiena.lv"));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
