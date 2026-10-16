package com.bottlestore.config;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * CORS restrito as origens configuradas em {@code app.cors.allowed-origins}
 * (variavel de ambiente CORS_ALLOWED_ORIGINS). Nunca usar "*".
 */
@Configuration
public class ConfiguracaoWeb implements WebMvcConfigurer {

    private final List<String> origensPermitidas;

    public ConfiguracaoWeb(@Value("${app.cors.allowed-origins}") List<String> origensPermitidas) {
        this.origensPermitidas = origensPermitidas;
    }

    @Override
    public void addCorsMappings(CorsRegistry registo) {
        registo.addMapping("/api/**")
                .allowedOrigins(origensPermitidas.toArray(String[]::new))
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("Authorization", "Content-Type")
                .maxAge(3600);
    }
}
