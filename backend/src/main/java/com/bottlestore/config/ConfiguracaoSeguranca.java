package com.bottlestore.config;

import com.bottlestore.auth.ConversorDeTokenParaPapel;
import com.bottlestore.auth.ServicoDeAutenticacao;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Seguranca da API.
 *
 * <p>A loja autentica-se a si mesma. O email e a password vivem na tabela
 * {@code users} (a password em BCrypt), o token e assinado por nos com a chave
 * que esta no ambiente, e nada disto precisa de rede: a loja abre com a
 * internet em baixo.
 *
 * <p>A API continua sem estado: cada pedido traz o seu token, nao ha sessoes e
 * nao ha CSRF a proteger. As permissoes por papel ficam nos controladores, com
 * {@code @PreAuthorize}, ao lado de cada operacao -- e o papel e lido da base a
 * cada pedido, nao do token, para que retirar o acesso a alguem valha no pedido
 * seguinte.
 */
@Configuration
@EnableMethodSecurity
public class ConfiguracaoSeguranca {

    /**
     * Minimo de bytes da chave HS256.
     *
     * <p>O HMAC-SHA256 trabalha em blocos de 256 bits. Uma chave mais curta nao
     * e rejeitada pela biblioteca, mas enfraquece a assinatura em silencio --
     * que e o pior sitio para se ser permissivo.
     */
    private static final int MINIMO_DE_BYTES_DA_CHAVE = 32;

    private final String segredo;
    private final List<String> origensPermitidas;

    public ConfiguracaoSeguranca(
            @Value("${app.auth.segredo}") String segredo,
            @Value("${app.cors.allowed-origins}") List<String> origensPermitidas) {
        this.segredo = segredo;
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
                        // A unica porta aberta sem token: e aqui que ele se
                        // ganha. Esta protegida pelo TravaoDeTentativas, nao
                        // por autenticacao -- nao havia como.
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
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
     * BCrypt: guarda-se o resultado, nunca a password.
     *
     * <p>Mesmo com a base de dados roubada, as passwords nao se leem -- e e por
     * isso que vale a pena ser lento de proposito.
     */
    @Bean
    public PasswordEncoder encriptadorDePasswords() {
        return new BCryptPasswordEncoder();
    }

    /** Assina os tokens desta loja. */
    @Bean
    public JwtEncoder emissorDeJwt() {
        return new NimbusJwtEncoder(new ImmutableSecret<>(chave()));
    }

    /**
     * Valida os nossos tokens.
     *
     * <p>Mesma chave, so HS256, e o emissor confirmado. Os testes substituem
     * este bean quando precisam.
     */
    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    public JwtDecoder descodificadorDeJwt() {
        NimbusJwtDecoder descodificador = NimbusJwtDecoder
                .withSecretKey(chave())
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        descodificador.setJwtValidator(
                JwtValidators.createDefaultWithIssuer(ServicoDeAutenticacao.EMISSOR));
        return descodificador;
    }

    /**
     * A chave que assina e verifica.
     *
     * <p>Rebenta no arranque se faltar, em vez de arrancar e so falhar quando
     * alguem tentar entrar. E tambem a razao de ela ter de ser guardada como se
     * guarda a password da base: quem a tiver forja um token de dono.
     */
    private SecretKey chave() {
        if (segredo == null || segredo.isBlank()) {
            throw new IllegalStateException(
                    "Falta a variável de ambiente AUTH_SEGREDO "
                            + "(ver backend/.env.example). Gerar uma: openssl rand -base64 48");
        }
        byte[] bytes = segredo.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MINIMO_DE_BYTES_DA_CHAVE) {
            throw new IllegalStateException(
                    "AUTH_SEGREDO tem %d bytes e precisa de pelo menos %d. "
                            .formatted(bytes.length, MINIMO_DE_BYTES_DA_CHAVE)
                            + "Gerar uma: openssl rand -base64 48");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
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
