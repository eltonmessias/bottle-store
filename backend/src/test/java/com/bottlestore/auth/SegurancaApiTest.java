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
    private static final UUID ID_GERENTE =
            UUID.fromString("00000000-0000-4000-8000-00000000000b");
    private static final UUID ID_CAIXA =
            UUID.fromString("00000000-0000-4000-8000-00000000000d");
    private static final UUID ID_DESCONHECIDO =
            UUID.fromString("00000000-0000-4000-8000-00000000000c");

    /** Junta o token do utilizador ao pedido. */
    private static MockHttpServletRequestBuilder como(MockHttpServletRequestBuilder pedido,
            UUID utilizador) {
        return pedido.header(HttpHeaders.AUTHORIZATION,
                "Bearer " + ChaveJwtDeTeste.token(utilizador));
    }

    @Autowired
    private com.bottlestore.cash.SessaoDeCaixaRepository sessoes;

    /**
     * Abre a caixa, que e o que o caixa e o gerente precisam para entrar.
     *
     * <p>Sem isto nenhum deles passa da autenticacao -- e e esse o ponto da
     * caixa. Fica junto aos perfis porque sao as duas metades da mesma
     * condicao: ter perfil e haver caixa aberta.
     */
    private void comCaixaAberta() {
        java.time.OffsetDateTime agora = java.time.OffsetDateTime.now();
        sessoes.save(new com.bottlestore.cash.SessaoDeCaixa(
                ID_DONO, agora, agora.plusHours(8)));
    }

    /** Cria um perfil de cada papel, como se o dono os tivesse registado. */
    private void comOsTresPapeis() {
        perfis.save(new Perfil(ID_DONO, LOJA_DE_TESTE, "Dona Maria", PapelUtilizador.DONO));
        perfis.save(new Perfil(ID_GERENTE, LOJA_DE_TESTE, "João", PapelUtilizador.GERENTE));
        perfis.save(new Perfil(ID_CAIXA, LOJA_DE_TESTE, "Ana", PapelUtilizador.CAIXA));
        // Tem de ser depois dos perfis: a caixa aponta para quem a abriu.
        perfis.flush();
        comCaixaAberta();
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
        @DisplayName("numa loja sem ninguém, ninguém entra — nem com um token bem assinado")
        void lojaVaziaNaoDeixaEntrar() throws Exception {
            // Antes, o primeiro a autenticar-se ficava dono. Com a
            // autenticação local isso desapareceu: um token só é emitido a
            // quem já tem perfil, por isso um token válido para um `sub` que
            // não existe é um token forjado, ou de um perfil apagado.
            assertThat(perfis.count()).isZero();

            mvc.perform(como(get("/api/me"), ID_DONO))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("PERFIL_NAO_REGISTADO"));
        }

        @Test
        @DisplayName("quem não está registado na loja não entra")
        void utilizadorSemPerfil() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/products"), ID_DESCONHECIDO))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("PERFIL_NAO_REGISTADO"))
                    .andExpect(jsonPath("$.mensagem").value(
                            org.hamcrest.Matchers.containsString("Pede ao dono")));
        }
    }

    // -------------------------------------------------------------- permissoes

    @Nested
    @DisplayName("o gerente toma conta do balcão")
    class Gerente {

        @Test
        @DisplayName("vê o catálogo, o stock e o histórico de vendas")
        void vePorOndeTrabalha() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/products"), ID_GERENTE)).andExpect(status().isOk());
            mvc.perform(como(get("/api/stock"), ID_GERENTE)).andExpect(status().isOk());
            mvc.perform(como(get("/api/sales"), ID_GERENTE)).andExpect(status().isOk());
        }

        @Test
        @DisplayName("cria produtos e categorias")
        void criaOCatalogo() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(post("/api/categories"), ID_GERENTE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Cerveja\"}"))
                    .andExpect(status().isCreated());
            mvc.perform(como(post("/api/products"), ID_GERENTE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Castle", "unidadeBase": "embalagem",
                                     "stockInicial": 0, "stockMinimo": 0,
                                     "niveis": [{"nome": "Caixa", "fatorBase": 4,
                                                 "precoCompra": 1000, "precoVenda": 1400}]}
                                    """))
                    .andExpect(status().isCreated());
        }

        @Test
        @DisplayName("dá entrada de stock")
        void daEntrada() throws Exception {
            comOsTresPapeis();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(post("/api/stock/movements"), ID_GERENTE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "entrada", "quantidade": 50}
                                    """.formatted(produto.get("id").asText())))
                    .andExpect(status().isCreated());
        }

        @Test
        @DisplayName("vende e cancela a venda que correu mal")
        void vendeECancela() throws Exception {
            comOsTresPapeis();
            JsonNode produto = json.readTree(criarProdutoComoDono());
            String vendaId = UUID.randomUUID().toString();

            mvc.perform(como(post("/api/sales"), ID_GERENTE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 2}],
                                     "desconto": 0, "formaPagamento": "mpesa"}
                                    """.formatted(vendaId, produto.get("id").asText(),
                                    produto.get("niveis").get(0).get("id").asText())))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.criadoPor").value(ID_GERENTE.toString()));

            mvc.perform(como(post("/api/sales/" + vendaId + "/cancel"), ID_GERENTE))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("não vê relatórios: as contas do negócio são do dono")
        void naoVeRelatorios() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/reports/daily"), ID_GERENTE))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("SEM_PERMISSAO"));
            mvc.perform(como(get("/api/reports/top-products"), ID_GERENTE))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/reports/stock-value"), ID_GERENTE))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/reports/export.csv"), ID_GERENTE))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("não decide quem entra na loja")
        void naoGereUtilizadores() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/profiles"), ID_GERENTE))
                    .andExpect(status().isForbidden());
            mvc.perform(como(post("/api/profiles"), ID_GERENTE)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email": "eu@loja.test", "password": "umaPasswordLonga",
                                     "nome": "Eu dono", "papel": "dono"}
                                    """))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("vê o seu próprio perfil")
        void veOSeuPerfil() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/me"), ID_GERENTE))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("gerente"))
                    .andExpect(jsonPath("$.dono").value(false))
                    .andExpect(jsonPath("$.nome").value("João"));
        }
    }

    // -------------------------------------------------------------- caixa

    @Nested
    @DisplayName("o caixa só vende")
    class Caixa {

        @Test
        @DisplayName("vê o catálogo, que é com ele que vende")
        void veOCatalogo() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/products"), ID_CAIXA)).andExpect(status().isOk());
        }

        @Test
        @DisplayName("regista a venda, e ela fica com o nome dele")
        void vende() throws Exception {
            comOsTresPapeis();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(post("/api/sales"), ID_CAIXA)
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
                    .andExpect(jsonPath("$.criadoPor").value(ID_CAIXA.toString()));
        }

        @Test
        @DisplayName("não vê o stock nem o histórico de vendas")
        void naoVeOQueNaoEDoBalcao() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/stock"), ID_CAIXA)).andExpect(status().isForbidden());
            mvc.perform(como(get("/api/sales"), ID_CAIXA)).andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("não mexe no catálogo nem no stock")
        void naoMexeNoCatalogo() throws Exception {
            comOsTresPapeis();
            JsonNode produto = json.readTree(criarProdutoComoDono());

            mvc.perform(como(post("/api/products"), ID_CAIXA)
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

            mvc.perform(como(post("/api/stock/movements"), ID_CAIXA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "entrada", "quantidade": 10}
                                    """.formatted(produto.get("id").asText())))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("não cancela a venda que registou")
        void naoCancela() throws Exception {
            comOsTresPapeis();
            JsonNode produto = json.readTree(criarProdutoComoDono());
            String vendaId = UUID.randomUUID().toString();

            mvc.perform(como(post("/api/sales"), ID_CAIXA)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"id": "%s",
                             "itens": [{"produtoId": "%s", "nivelId": "%s", "quantidade": 1}],
                             "desconto": 0, "formaPagamento": "mpesa"}
                            """.formatted(vendaId, produto.get("id").asText(),
                            produto.get("niveis").get(0).get("id").asText())))
                    .andExpect(status().isCreated());

            mvc.perform(como(post("/api/sales/" + vendaId + "/cancel"), ID_CAIXA))
                    .andExpect(status().isForbidden());
            // O gerente consegue.
            mvc.perform(como(post("/api/sales/" + vendaId + "/cancel"), ID_GERENTE))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("não vê relatórios nem utilizadores")
        void naoVeOEscritorio() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/reports/daily"), ID_CAIXA))
                    .andExpect(status().isForbidden());
            mvc.perform(como(get("/api/profiles"), ID_CAIXA))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("vê o seu próprio perfil")
        void veOSeuPerfil() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/me"), ID_CAIXA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("caixa"))
                    .andExpect(jsonPath("$.dono").value(false))
                    .andExpect(jsonPath("$.nome").value("Ana"));
        }
    }

    // ---------------------------------------------------- gestao de perfis

    @Nested
    @DisplayName("o dono gere os utilizadores")
    class GestaoDePerfis {

        @Test
        @DisplayName("regista um caixa, que passa a entrar")
        void registarCaixa() throws Exception {
            comOsTresPapeis();

            // O id já não vem no pedido — é o backend que o gera. O dono só
            // diz o email, uma password inicial e o papel.
            MvcResult resultado = mvc.perform(como(post("/api/profiles"), ID_DONO)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email": "rui@loja.test", "password": "umaPasswordLonga",
                                     "nome": "Rui", "papel": "caixa"}
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.nome").value("Rui"))
                    .andExpect(jsonPath("$.papel").value("caixa"))
                    .andReturn();

            UUID idDoRui = UUID.fromString(json
                    .readTree(resultado.getResponse().getContentAsString())
                    .get("id").asText());

            mvc.perform(como(get("/api/products"), idDoRui))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("dois perfis não podem ter o mesmo email")
        void emailNaoSeRepete() throws Exception {
            comOsTresPapeis();
            String pedido = """
                    {"email": "rui@loja.test", "password": "umaPasswordLonga",
                     "nome": "Rui", "papel": "caixa"}
                    """;

            mvc.perform(como(post("/api/profiles"), ID_DONO)
                            .contentType(MediaType.APPLICATION_JSON).content(pedido))
                    .andExpect(status().isOk());

            // O email é o login: repetido, duas pessoas entravam uma pela outra.
            mvc.perform(como(post("/api/profiles"), ID_DONO)
                            .contentType(MediaType.APPLICATION_JSON).content(pedido))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("EMAIL_EM_USO"));
        }

        @Test
        @DisplayName("promove um gerente a dono")
        void promoverGerente() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(put("/api/profiles/" + ID_GERENTE + "/papel"), ID_DONO)
                            .param("papel", "dono"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("dono"));

            // E agora já vê relatórios.
            mvc.perform(como(get("/api/reports/daily"), ID_GERENTE))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("a loja não pode ficar sem nenhum dono")
        void naoFicaSemDono() throws Exception {
            perfis.save(new Perfil(ID_DONO, LOJA_DE_TESTE, "Dona Maria",
                    PapelUtilizador.DONO));

            mvc.perform(como(put("/api/profiles/" + ID_DONO + "/papel"), ID_DONO)
                            .param("papel", "gerente"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("ULTIMO_DONO"));
        }

        @Test
        @DisplayName("retirar o acesso fecha a porta, sem apagar quem registou as vendas")
        void retirarAcesso() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(delete("/api/profiles/" + ID_CAIXA), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(false))
                    .andExpect(jsonPath("$.nome").value("Ana"));

            // Já não entra, mesmo com um token válido do Supabase.
            mvc.perform(como(get("/api/products"), ID_CAIXA))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("PERFIL_NAO_REGISTADO"));

            // Mas continua na lista, porque é dele o nome nas vendas que fez.
            mvc.perform(como(get("/api/profiles"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(3));
        }

        @Test
        @DisplayName("devolver o acesso deixa entrar outra vez")
        void devolverAcesso() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(delete("/api/profiles/" + ID_GERENTE), ID_DONO))
                    .andExpect(status().isOk());
            mvc.perform(como(get("/api/stock"), ID_GERENTE))
                    .andExpect(status().isUnauthorized());

            mvc.perform(como(post("/api/profiles/" + ID_GERENTE + "/reactivate"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(true));

            mvc.perform(como(get("/api/stock"), ID_GERENTE))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("a loja não fica sem nenhum dono que entre")
        void naoFicaSemDonoQueEntre() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(delete("/api/profiles/" + ID_DONO), ID_DONO))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("ULTIMO_DONO"));
        }

        @Test
        @DisplayName("quem perdeu o acesso recupera-o por reactivação, não por novo registo")
        void recuperarAcessoEPorReactivacao() throws Exception {
            comOsTresPapeis();
            mvc.perform(como(delete("/api/profiles/" + ID_CAIXA), ID_DONO))
                    .andExpect(status().isOk());
            mvc.perform(como(get("/api/products"), ID_CAIXA))
                    .andExpect(status().isUnauthorized());

            // Registar outra vez já não é o caminho: criava uma segunda conta.
            // O caminho é devolver-lhe a entrada, e a venda que ela registou
            // continua em nome do mesmo perfil.
            mvc.perform(como(post("/api/profiles/" + ID_CAIXA + "/reactivate"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(true));

            mvc.perform(como(get("/api/products"), ID_CAIXA))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("quem não é dono não retira o acesso a ninguém")
        void soODonoRetiraAcesso() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(delete("/api/profiles/" + ID_CAIXA), ID_GERENTE))
                    .andExpect(status().isForbidden());
        }

        @Test
        @DisplayName("lista os utilizadores da loja")
        void listarUtilizadores() throws Exception {
            comOsTresPapeis();

            mvc.perform(como(get("/api/profiles"), ID_DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(3))
                    // Vem por ordem de nome: Ana, Dona Maria, João.
                    .andExpect(jsonPath("$.conteudo[0].nome").value("Ana"))
                    .andExpect(jsonPath("$.conteudo[0].papel").value("caixa"))
                    .andExpect(jsonPath("$.conteudo[1].papel").value("dono"))
                    .andExpect(jsonPath("$.conteudo[2].papel").value("gerente"));
        }
    }
}
