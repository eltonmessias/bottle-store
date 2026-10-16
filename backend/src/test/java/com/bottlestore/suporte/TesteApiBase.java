package com.bottlestore.suporte;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.bottlestore.TesteIntegracaoBase;
import java.util.UUID;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.transaction.annotation.Transactional;

/**
 * Base dos testes de API: MockMvc com um token de dono em todos os pedidos.
 *
 * <p>Assim os testes das regras de negocio nao tem de carregar o token a cada
 * chamada. As permissoes por papel sao testadas a parte, em
 * {@code SegurancaApiTest}, com tokens proprios.
 *
 * <p>O dono aparece por si: a tabela {@code profiles} comeca vazia em cada
 * teste e o primeiro utilizador a entrar numa loja nova fica dono.
 */
@AutoConfigureMockMvc
@Transactional
@Import(TesteApiBase.TokenPorOmissao.class)
public abstract class TesteApiBase extends TesteIntegracaoBase {

    /** Dono usado por omissão nos testes de API. */
    public static final UUID ID_DO_DONO =
            UUID.fromString("00000000-0000-4000-8000-000000000001");

    @TestConfiguration
    public static class TokenPorOmissao {

        @Bean
        MockMvcBuilderCustomizer tokenDeDono() {
            String token = ChaveJwtDeTeste.token(ID_DO_DONO, "dono@loja.test");
            return construtor -> construtor.defaultRequest(
                    get("/").header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
        }
    }
}
