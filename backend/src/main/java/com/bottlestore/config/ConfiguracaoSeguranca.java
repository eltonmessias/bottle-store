package com.bottlestore.config;

import com.bottlestore.auth.ConversorDeTokenParaPapel;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Seguranca da API.
 *
 * <p>A API e sem estado: cada pedido traz o JWT emitido pelo Supabase Auth, que
 * e validado contra as chaves publicas do projeto (JWKS). O backend nunca ve
 * passwords nem guarda segredos de autenticacao.
 *
 * <p>As permissoes por papel ficam nos controladores, com {@code @PreAuthorize},
 * ao lado de cada operacao.
 */
@Configuration
@EnableMethodSecurity
public class ConfiguracaoSeguranca {

    private final String issuer;
    private final String jwksUri;
    private final List<String> origensPermitidas;

    public ConfiguracaoSeguranca(
            @Value("${app.auth.issuer}") String issuer,
            @Value("${app.auth.jwks-uri}") String jwksUri,
            @Value("${app.cors.allowed-origins}") List<String> origensPermitidas) {
        this.issuer = issuer;
        this.jwksUri = jwksUri;
        this.origensPermitidas = origensPermitidas;
    }

    @Bean
    public SecurityFilterChain cadeiaDeFiltros(HttpSecurity http,
            ConversorDeTokenParaPapel conversor, ErrosDeSeguranca erros) throws Exception {

        http
                .cors(cors -> cors.configurationSource(fonteDeCors()))
                // Sem sessoes nem CSRF: a autenticacao e o token em cada pedido.
                .csrf(csrf -> csrf.disable())
                .sessionManagement(sessoes ->
                        sessoes.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(pedidos -> pedidos
                        // O browser envia o preflight sem o cabecalho Authorization.
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(conversor))
                        .authenticationEntryPoint(erros)
                        .accessDeniedHandler(erros))
                .exceptionHandling(excecoes -> excecoes
                        .authenticationEntryPoint(erros)
                        .accessDeniedHandler(erros));

        return http.build();
    }

    /**
     * Descodificador dos tokens do Supabase.
     *
     * <p>Aceita so ES256, o algoritmo que o Supabase usa com chaves
     * assimetricas, e confirma o emissor — um token de outro projeto nao serve.
     * Os testes substituem este bean por um que usa uma chave local.
     */
    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    public JwtDecoder descodificadorDeJwt() {
        if (jwksUri == null || jwksUri.isBlank()) {
            throw new IllegalStateException(
                    "Falta a variável de ambiente SUPABASE_JWKS_URI "
                            + "(ver backend/.env.example).");
        }

        NimbusJwtDecoder descodificador = NimbusJwtDecoder
                .withJwkSetUri(jwksUri)
                .jwsAlgorithm(SignatureAlgorithm.ES256)
                .build();

        OAuth2TokenValidator<Jwt> validador = issuer == null || issuer.isBlank()
                ? JwtValidators.createDefault()
                : JwtValidators.createDefaultWithIssuer(issuer);
        descodificador.setJwtValidator(validador);

        return descodificador;
    }

    /** CORS restrito as origens configuradas. Nunca "*". */
    @Bean
    public CorsConfigurationSource fonteDeCors() {
        CorsConfiguration configuracao = new CorsConfiguration();
        configuracao.setAllowedOrigins(origensPermitidas);
        configuracao.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuracao.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        configuracao.setExposedHeaders(List.of("Content-Disposition"));
        configuracao.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
        fonte.registerCorsConfiguration("/api/**", configuracao);
        return fonte;
    }
}
