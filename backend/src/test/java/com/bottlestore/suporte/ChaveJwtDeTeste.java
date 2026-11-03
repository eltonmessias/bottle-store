package com.bottlestore.suporte;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

/**
 * Assina tokens nos testes, com a mesma chave e o mesmo formato da aplicacao.
 *
 * <p>Deixou de haver descodificador de teste: estes tokens passam pelo
 * descodificador de producao, com a chave que o {@code TesteIntegracaoBase}
 * configura. Ou seja, os testes exercitam a validacao a serio -- antes
 * substituiam-na, e o que estava debaixo nunca era corrido.
 */
public final class ChaveJwtDeTeste {

    /** O emissor dos nossos tokens, como em producao. */
    public static final String EMISSOR = "bottle-store";

    /**
     * Chave dos testes.
     *
     * <p>Com 32 bytes ou mais, como o HS256 exige. Nao e segredo nenhum e nao
     * serve em lado nenhum a nao ser aqui -- em producao vem do ambiente.
     */
    public static final String SEGREDO =
            "chave-de-teste-que-nao-serve-para-nada-em-producao-0123456789";

    /** Outra chave, para provar que um token assinado por outro e recusado. */
    private static final String SEGREDO_ESTRANHO =
            "outra-chave-qualquer-que-nao-e-a-nossa-9876543210-abcdefghij";

    private ChaveJwtDeTeste() {
    }

    /** Token valido para o utilizador indicado. */
    public static String token(UUID utilizador, String email) {
        return assinar(SEGREDO, reivindicacoes(utilizador, email, Instant.now()));
    }

    public static String token(UUID utilizador) {
        return token(utilizador, "balcao@loja.test");
    }

    /** Token que expirou há uma hora. */
    public static String tokenExpirado(UUID utilizador) {
        Instant emitidoEm = Instant.now().minus(Duration.ofHours(26));
        return assinar(SEGREDO, reivindicacoes(utilizador, "balcao@loja.test", emitidoEm));
    }

    /** Token bem formado, mas assinado com outra chave. */
    public static String tokenDeOutroProjeto(UUID utilizador) {
        return assinar(SEGREDO_ESTRANHO,
                reivindicacoes(utilizador, "balcao@loja.test", Instant.now()));
    }

    private static JWTClaimsSet reivindicacoes(UUID utilizador, String email, Instant emitidoEm) {
        return new JWTClaimsSet.Builder()
                .issuer(EMISSOR)
                .subject(utilizador.toString())
                .issueTime(Date.from(emitidoEm))
                .expirationTime(Date.from(emitidoEm.plus(Duration.ofHours(24))))
                .claim("nome", "Utilizador de Teste")
                .claim("email", email)
                .build();
    }

    private static String assinar(String segredo, JWTClaimsSet reivindicacoes) {
        try {
            SignedJWT jwt = new SignedJWT(
                    new JWSHeader.Builder(JWSAlgorithm.HS256)
                            .type(JOSEObjectType.JWT)
                            .build(),
                    reivindicacoes);
            jwt.sign(new MACSigner(segredo.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            return jwt.serialize();
        } catch (Exception excecao) {
            throw new IllegalStateException("Não foi possível assinar o token de teste", excecao);
        }
    }
}
