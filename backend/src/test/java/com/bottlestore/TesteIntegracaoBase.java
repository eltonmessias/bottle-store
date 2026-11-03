package com.bottlestore;

import com.bottlestore.suporte.ChaveJwtDeTeste;
import com.bottlestore.tenant.ContextoDoTenant;
import java.util.UUID;
import org.springframework.boot.test.context.SpringBootTest;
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
        // A mesma chave com que o ChaveJwtDeTeste assina. Nao ha
        // descodificador de teste: estes tokens passam pelo de producao.
        "app.auth.segredo=" + ChaveJwtDeTeste.SEGREDO,
        // O arranque do primeiro dono nao corre nos testes: cada teste cria os
        // perfis de que precisa, e um dono a mais atrapalhava as contagens.
        "app.auth.dono.email=",
        "app.auth.dono.password="
})
public abstract class TesteIntegracaoBase {

    /**
     * A loja que a migracao V6 deixa criada.
     *
     * <p>Nao e um valor inventado para os testes: e o id que a migracao
     * escreve, e e nela que fica todo o historico de quem ja usava isto antes
     * de haver lojas. Os testes usam-na pela mesma razao que a aplicacao usa.
     */
    public static final UUID LOJA_DE_TESTE =
            UUID.fromString("00000000-0000-0000-0000-000000000001");

    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine")
                    .withDatabaseName("bottlestore")
                    .withUsername("bottlestore")
                    .withPassword("bottlestore");

    static {
        POSTGRES.start();

        // A loja fica pousada antes de qualquer teste correr, e nao por teste.
        //
        // O Hibernate le a loja UMA vez, quando abre a sessao, e fixa-a para o
        // resto dela. Nestes testes a transacao -- e com ela a sessao -- abre
        // antes do @BeforeEach e antes do pedido que autentica, por isso pousar
        // a loja mais tarde nao chegava a tempo: a sessao ja estava aberta com
        // a loja nenhuma e as insercoes rebentavam na chave estrangeira.
        //
        // Na aplicacao a serio isto nao acontece: quem autentica pousa a loja e
        // fecha a sua transacao, e a transacao do controlador abre uma sessao
        // nova, ja com a loja certa. E tambem o que torna impossivel uma sessao
        // ver duas lojas -- ver ContextoDoTenant.
        ContextoDoTenant.definir(LOJA_DE_TESTE);
    }

    @DynamicPropertySource
    static void propriedadesDaBaseDeDados(DynamicPropertyRegistry registo) {
        registo.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registo.add("spring.datasource.username", POSTGRES::getUsername);
        registo.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
