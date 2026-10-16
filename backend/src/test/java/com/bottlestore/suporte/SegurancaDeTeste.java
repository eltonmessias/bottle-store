package com.bottlestore.suporte;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.JwtDecoder;

/**
 * Substitui o descodificador de produção pelo da chave local, para os testes
 * não irem buscar o JWKS do Supabase. Todo o resto da cadeia de segurança é a
 * de produção.
 */
@TestConfiguration
public class SegurancaDeTeste {

    @Bean
    @Primary
    public JwtDecoder descodificadorDeTeste() {
        return ChaveJwtDeTeste.descodificador();
    }
}
