package com.bottlestore.suporte;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.proc.JWSVerificationKeySelector;
import com.nimbusds.jose.proc.SecurityContext;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.nimbusds.jwt.proc.DefaultJWTProcessor;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;

/**
 * Chave ES256 local para assinar tokens nos testes.
 *
 * <p>Os tokens tem a mesma forma dos do Supabase (ES256, {@code sub} com o uuid
 * do utilizador, {@code email}, {@code user_metadata}), mas sao assinados aqui:
 * os testes nao dependem da rede nem de credenciais.
 */
public final class ChaveJwtDeTeste {

    public static final String EMISSOR = "https://projeto-de-teste.supabase.co/auth/v1";

    /** Chave do "nosso" projeto de teste. */
    private static final ECKey CHAVE = gerar("chave-de-teste");

    /** Chave de outro projeto, para testar que um token estranho e recusado. */
    private static final ECKey CHAVE_ESTRANHA = gerar("chave-de-outro-projeto");

    private ChaveJwtDeTeste() {
    }

    private static ECKey gerar(String id) {
        try {
            return new ECKeyGenerator(Curve.P_256).keyID(id).generate();
        } catch (Exception excecao) {
            throw new IllegalStateException("Não foi possível gerar a chave de teste", excecao);
        }
    }

    /** Token valido para o utilizador indicado. */
    public static String token(UUID utilizador, String email) {
        return assinar(CHAVE, reivindicacoes(utilizador, email, Instant.now()));
    }

    public static String token(UUID utilizador) {
        return token(utilizador, "balcao@loja.test");
    }

    /** Token que expirou há uma hora. */
    public static String tokenExpirado(UUID utilizador) {
        Instant emitidoEm = Instant.now().minus(Duration.ofHours(2));
        return assinar(CHAVE, reivindicacoes(utilizador, "balcao@loja.test", emitidoEm));
    }

    /** Token bem formado, mas assinado por outro projeto. */
    public static String tokenDeOutroProjeto(UUID utilizador) {
        return assinar(CHAVE_ESTRANHA,
                reivindicacoes(utilizador, "balcao@loja.test", Instant.now()));
    }

    private static JWTClaimsSet reivindicacoes(UUID utilizador, String email, Instant emitidoEm) {
        return new JWTClaimsSet.Builder()
                .issuer(EMISSOR)
                .subject(utilizador.toString())
                .audience("authenticated")
                .issueTime(Date.from(emitidoEm))
                .expirationTime(Date.from(emitidoEm.plus(Duration.ofHours(1))))
                .claim("email", email)
                .claim("role", "authenticated")
                .claim("user_metadata", Map.of("nome", "Utilizador de Teste"))
                .build();
    }

    private static String assinar(ECKey chave, JWTClaimsSet reivindicacoes) {
        try {
            SignedJWT jwt = new SignedJWT(
                    new JWSHeader.Builder(JWSAlgorithm.ES256)
                            .keyID(chave.getKeyID())
                            .type(JOSEObjectType.JWT)
                            .build(),
                    reivindicacoes);
            jwt.sign(new ECDSASigner(chave));
            return jwt.serialize();
        } catch (Exception excecao) {
            throw new IllegalStateException("Não foi possível assinar o token de teste", excecao);
        }
    }

    /**
     * Descodificador equivalente ao de producao — ES256 e emissor validado —
     * mas a usar a chave publica local em vez do JWKS do Supabase.
     */
    public static JwtDecoder descodificador() {
        DefaultJWTProcessor<SecurityContext> processador = new DefaultJWTProcessor<>();
        processador.setJWSKeySelector(new JWSVerificationKeySelector<>(
                JWSAlgorithm.ES256,
                new ImmutableJWKSet<>(new JWKSet(CHAVE.toPublicJWK()))));
        // A validacao das datas e do emissor fica para o validador do Spring.
        processador.setJWTClaimsSetVerifier((reivindicacoes, contexto) -> {
        });

        NimbusJwtDecoder descodificador = new NimbusJwtDecoder(processador);
        descodificador.setJwtValidator(JwtValidators.createDefaultWithIssuer(EMISSOR));
        return descodificador;
    }
}
