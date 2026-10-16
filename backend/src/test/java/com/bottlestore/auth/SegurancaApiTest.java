package com.bottlestore.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.TesteIntegracaoBase;
import com.bottlestore.suporte.ChaveJwtDeTeste;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/**
 * Autenticacao e permissoes por papel.
 *
 * <p>Esta classe estende a base sem token por omissao: cada pedido traz (ou nao
 * traz) o seu proprio token, que e por isso que se esta a testar.
 */
@AutoConfigureMockMvc
@Transactional
@DisplayName("Segurança da API")
class SegurancaApiTest extends TesteIntegracaoBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private PerfilRepository perfis;

    private static final UUID ID_DONO = UUID.fromString("00000000-0000-4000-8000-00000000000a");
    private static final UUID ID_FUNCIONARIO =
            UUID.fromString("00000000-0000-4000-8000-00000000000b");
    private static final UUID ID_DESCONHECIDO =
            UUID.fromString("00000000-0000-4000-8000-00000000000c");

    /** Junta o token do utilizador ao pedido. */
    private static MockHttpServletRequestBuilder como(MockHttpServletRequestBuilder pedido,
            UUID utilizador) {
        return pedido.header(HttpHeaders.AUTHORIZATION,
                "Bearer " + ChaveJwtDeTeste.token(utilizador));
    }

    /** Cria os perfis de dono e de funcionario, como se o dono os tivesse registado. */
    private void comDonoEFuncionario() {
        perfis.save(new Perfil(ID_DONO, "Dona Maria", PapelUtilizador.DONO));
        perfis.save(new Perfil(ID_FUNCIONARIO, "João", PapelUtilizador.FUNCIONARIO));
    }

    private String criarProdutoComoDono() throws Exception {
        MvcResult resultado = mvc.perform(como(post("/api/products"), ID_DONO)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nome": "Cerveja 2M", "unidadeBase": "unidade",
                                 "stockInicial": 100, "stockMinimo": 0,
                                 "niveis": [{"nome": "Unidade", "fatorBase": 1,
                                             "precoCompra": 60, "precoVenda": 90}]}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        return resultado.getResponse().getContentAsString();
    }

    // ------------------------------------------------------------ autenticacao

    @Nested
    @DisplayName("autenticação")
    class Autenticacao {

        @Test
        @DisplayName("sem token, a API responde 401 em Português")
        void semToken() throws Exception {
            mvc.perform(get("/api/products"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("NAO_AUTENTICADO"))
                    .andExpect(jsonPath("$.mensagem")
                            .value("Precisa de iniciar sessão para continuar."));
        }

        @Test
        @DisplayName("um token expirado é recusado")
        void tokenExpirado() throws Exception {
            mvc.perform(get("/api/products").header(HttpHeaders.AUTHORIZATION,
                            "Bearer " + ChaveJwtDeTeste.tokenExpirado(ID_DONO)))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("um token de outro projeto é recusado")
        void tokenDeOutroProjeto() throws Exception {
            mvc.perform(get("/api/products").header(HttpHeaders.AUTHORIZATION,
                            "Bearer " + ChaveJwtDeTeste.tokenDeOutroProjeto(ID_DONO)))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("um token inventado é recusado")
        void tokenInventado() throws Exception {
            mvc.perform(get("/api/products")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer nao-e-um-token"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("o estado do serviço responde sem token")
        void estadoDoServicoEPublico() throws Exception {
            mvc.perform(get("/actuator/health"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("UP"));
        }

        @Test
        @DisplayName("o primeiro utilizador de uma loja nova fica dono")
        void primeiroUtilizadorFicaDono() throws Exception {
            assertThat(perfis.count()).isZero();

            mvc.perform(como(get("/api/me"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("dono"))
                    .andExpect(jsonPath("$.dono").value(true))
                    .andExpect(jsonPath("$.nome").value("Utilizador de Teste"));
        }

        @Test
        @DisplayName("quem não está registado na loja não entra")
        void utilizadorSemPerfil() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/products"), ID_DESCONHECIDO))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("PERFIL_NAO_REGISTADO"))
                    .andExpect(jsonPath("$.mensagem").value(
                            org.hamcrest.Matchers.containsString("Pede ao dono")));
        }
    }

    // -------------------------------------------------------------- permissoes

    @Nested
    @DisplayName("o funcionário vende mas não manda")
    class Funcionario {

        @Test
        @DisplayName("pode listar produtos e stock")
        void podeVerOCatalogo() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/products"), ID_FUNCIONARIO))
                    .andExpect(status().isOk());
            mvc.perform(como(get("/api/stock"), ID_FUNCIONARIO))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("pode registar uma venda, e a venda fica com o nome dele")
        void podeVender() throws Exception {
            comDonoEFuncionario();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(post("/api/sales"), ID_FUNCIONARIO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 2}],
                                     "desconto": 0, "formaPagamento": "mpesa"}
                                    """.formatted(UUID.randomUUID(),
                                    produto.get("id").asText(),
                                    produto.get("niveis").get(0).get("id").asText())))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.criadoPor").value(ID_FUNCIONARIO.toString()));
        }

        @Test
        @DisplayName("pode registar uma entrada de stock")
        void podeRegistarEntrada() throws Exception {
            comDonoEFuncionario();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(post("/api/stock/movements"), ID_FUNCIONARIO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "entrada", "quantidade": 50}
                                    """.formatted(produto.get("id").asText())))
                    .andExpect(status().isCreated());
        }

        @Test
        @DisplayName("não pode criar produtos")
        void naoPodeCriarProdutos() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(post("/api/products"), ID_FUNCIONARIO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "X", "unidadeBase": "unidade",
                                     "niveis": [{"nome": "Unidade", "fatorBase": 1,
                                                 "precoCompra": 1, "precoVenda": 2}]}
                                    """))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("SEM_PERMISSAO"))
                    .andExpect(jsonPath("$.mensagem")
                            .value("Não tem permissão para esta operação."));
        }

        @Test
        @DisplayName("não pode desativar produtos nem criar categorias")
        void naoPodeMexerNoCatalogo() throws Exception {
            comDonoEFuncionario();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(delete("/api/products/" + produto.get("id").asText()),
                            ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            mvc.perform(como(post("/api/categories"), ID_FUNCIONARIO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Cerveja\"}"))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("não pode cancelar vendas")
        void naoPodeCancelar() throws Exception {
            comDonoEFuncionario();
            JsonNode produto = json.readTree(criarProdutoComoDono());
            String vendaId = UUID.randomUUID().toString();

            mvc.perform(como(post("/api/sales"), ID_FUNCIONARIO)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"id": "%s",
                             "itens": [{"produtoId": "%s", "nivelId": "%s", "quantidade": 1}],
                             "desconto": 0, "formaPagamento": "mpesa"}
                            """.formatted(vendaId, produto.get("id").asText(),
                            produto.get("niveis").get(0).get("id").asText())))
                    .andExpect(status().isCreated());

            mvc.perform(como(post("/api/sales/" + vendaId + "/cancel"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            // O dono consegue.
            mvc.perform(como(post("/api/sales/" + vendaId + "/cancel"), ID_DONO))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("não pode ver relatórios nem exportar CSV")
        void naoPodeVerRelatorios() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/reports/daily"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/reports/top-products"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/reports/stock-value"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/reports/export.csv"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("não pode listar nem registar utilizadores")
        void naoPodeGerirUtilizadores() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/profiles"), ID_FUNCIONARIO))
                    .andExpect(status().isForbidden());
            mvc.perform(como(post("/api/profiles"), ID_FUNCIONARIO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "nome": "Eu dono", "papel": "dono"}
                                    """.formatted(ID_FUNCIONARIO)))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("vê o seu próprio perfil")
        void veOSeuPerfil() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/me"), ID_FUNCIONARIO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("funcionario"))
                    .andExpect(jsonPath("$.dono").value(false))
                    .andExpect(jsonPath("$.nome").value("João"));
        }
    }

    // ---------------------------------------------------- gestao de perfis

    @Nested
    @DisplayName("o dono gere os utilizadores")
    class GestaoDePerfis {

        @Test
        @DisplayName("registra um funcionário, que passa a entrar")
        void registarFuncionario() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(post("/api/profiles"), ID_DONO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "nome": "Ana", "papel": "funcionario"}
                                    """.formatted(ID_DESCONHECIDO)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.nome").value("Ana"))
                    .andExpect(jsonPath("$.papel").value("funcionario"));

            // Antes não entrava; agora entra.
            mvc.perform(como(get("/api/products"), ID_DESCONHECIDO))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("muda o papel de um funcionário para dono")
        void promoverFuncionario() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(put("/api/profiles/" + ID_FUNCIONARIO + "/papel"), ID_DONO)
                            .param("papel", "dono"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("dono"));

            // E agora já vê relatórios.
            mvc.perform(como(get("/api/reports/daily"), ID_FUNCIONARIO))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("a loja não pode ficar sem nenhum dono")
        void naoFicaSemDono() throws Exception {
            perfis.save(new Perfil(ID_DONO, "Dona Maria", PapelUtilizador.DONO));

            mvc.perform(como(put("/api/profiles/" + ID_DONO + "/papel"), ID_DONO)
                            .param("papel", "funcionario"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("ULTIMO_DONO"));
        }

        @Test
        @DisplayName("lista os utilizadores da loja")
        void listarUtilizadores() throws Exception {
            comDonoEFuncionario();

            mvc.perform(como(get("/api/profiles"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(2))
                    .andExpect(jsonPath("$.conteudo[0].nome").value("Dona Maria"));
        }
    }
}
