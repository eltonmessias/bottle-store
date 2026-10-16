package com.bottlestore;

import com.bottlestore.suporte.ChaveJwtDeTeste;
import com.bottlestore.suporte.SegurancaDeTeste;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Base dos testes de integracao: arranca um Postgres real em Docker e deixa o
 * Flyway aplicar as migracoes.
 *
 * <p>O contentor segue o padrao singleton — arranca uma unica vez e e
 * reutilizado por todas as classes de teste. Nao se usa {@code @Container},
 * porque a extensao do Testcontainers pararia o contentor no fim da primeira
 * classe. O contentor e removido no fim da execucao pelo Ryuk.
 */
@SpringBootTest(properties = {
        "app.auth.issuer=" + ChaveJwtDeTeste.EMISSOR,
        "app.auth.jwks-uri=https://projeto-de-teste.supabase.co/auth/v1/.well-known/jwks.json",
        "app.auth.auto-registo=false"
})
@Import(SegurancaDeTeste.class)
public abstract class TesteIntegracaoBase {

    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine")
                    .withDatabaseName("bottlestore")
                    .withUsername("bottlestore")
                    .withPassword("bottlestore");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void propriedadesDaBaseDeDados(DynamicPropertyRegistry registo) {
        registo.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registo.add("spring.datasource.username", POSTGRES::getUsername);
        registo.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
