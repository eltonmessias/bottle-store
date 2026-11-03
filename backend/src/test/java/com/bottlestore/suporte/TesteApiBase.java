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
 * <p>O dono e criado aqui, de proposito. Antes aparecia por si, porque o
 * primeiro a autenticar-se numa loja vazia ficava dono -- e isso desapareceu
 * com a autenticacao local: um token so e emitido a quem ja tem perfil, por
 * isso "autenticado mas sem perfil" deixou de ser um caso possivel. Criar o
 * dono a mao e mais explicito e deixa de esconder o arranque atras de um
 * efeito secundario da autenticacao.
 */
@AutoConfigureMockMvc
@Transactional
@Import(TesteApiBase.TokenPorOmissao.class)
public abstract class TesteApiBase extends TesteIntegracaoBase {

    /** Dono usado por omissão nos testes de API. */
    public static final UUID ID_DO_DONO =
            UUID.fromString("00000000-0000-4000-8000-000000000001");

    @org.springframework.beans.factory.annotation.Autowired
    private com.bottlestore.auth.PerfilRepository perfisDeTeste;

    /**
     * O dono dos pedidos por omissão.
     *
     * <p>Sem password: estes testes assinam o token directamente e não passam
     * pelo ecrã de entrada. Quem testa a entrada a sério é o
     * {@code AutenticacaoApiTest}.
     */
    @org.junit.jupiter.api.BeforeEach
    void oDonoPorOmissao() {
        if (perfisDeTeste.findById(ID_DO_DONO).isEmpty()) {
            perfisDeTeste.saveAndFlush(new com.bottlestore.auth.Perfil(
                    ID_DO_DONO, LOJA_DE_TESTE, "Dona Maria",
                    com.bottlestore.auth.PapelUtilizador.DONO));
        }
    }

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
