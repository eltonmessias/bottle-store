package com.bottlestore.product;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.suporte.TesteApiBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Integracao dos endpoints de produtos, categorias e stock contra um Postgres
 * real. Cobre os criterios de aceitacao da Parte 1 que dependem destas areas.
 */
@DisplayName("API de produtos e stock")
class ProdutoEStockApiTest extends TesteApiBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    // ---------------------------------------------------------------- produtos

    @Nested
    @DisplayName("criar produto")
    class CriarProduto {

        @Test
        @DisplayName("aceita um produto com 3 níveis, cada um com os seus preços")
        void produtoComTresNiveis() throws Exception {
            String corpo = """
                    {
                      "nome": "Cigarros SM",
                      "unidadeBase": "unidade",
                      "stockInicial": 0,
                      "stockMinimo": 40,
                      "niveis": [
                        {"nome": "Caixa",   "fatorBase": 200, "precoCompra": 7000,
                         "precoVenda": 8000, "ordem": 3},
                        {"nome": "Maço",    "fatorBase": 20,  "precoCompra": 700,
                         "precoVenda": 850,  "ordem": 2},
                        {"nome": "Unidade", "fatorBase": 1,   "precoCompra": 35,
                         "precoVenda": 50,   "ordem": 1}
                      ]
                    }
                    """;

            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(corpo))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.nome").value("Cigarros SM"))
                    .andExpect(jsonPath("$.niveis.length()").value(3))
                    // Os niveis vem do maior para o menor.
                    .andExpect(jsonPath("$.niveis[0].nome").value("Caixa"))
                    .andExpect(jsonPath("$.niveis[0].fatorBase").value(200.0))
                    .andExpect(jsonPath("$.niveis[2].nome").value("Unidade"))
                    .andExpect(jsonPath("$.stockAtual").value(0.0))
                    .andExpect(jsonPath("$.abaixoDoMinimo").value(true));
        }

        @Test
        @DisplayName("aceita um produto com um único nível")
        void produtoComUmNivel() throws Exception {
            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeProduto("Vinho Tinto", "25.000", """
                                    {"nome": "Garrafa", "fatorBase": 1, "precoCompra": 600,
                                     "precoVenda": 850, "ordem": 1}""")))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.niveis.length()").value(1))
                    .andExpect(jsonPath("$.stockAtual").value(25.0));
        }

        @Test
        @DisplayName("rejeita um produto com 4 níveis")
        void produtoComQuatroNiveis() throws Exception {
            String niveis = """
                    {"nome": "A", "fatorBase": 1000, "precoCompra": 1, "precoVenda": 2},
                    {"nome": "B", "fatorBase": 100,  "precoCompra": 1, "precoVenda": 2},
                    {"nome": "C", "fatorBase": 10,   "precoCompra": 1, "precoVenda": 2},
                    {"nome": "D", "fatorBase": 1,    "precoCompra": 1, "precoVenda": 2}""";

            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeProduto("Demasiados níveis", "0", niveis)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                    .andExpect(jsonPath("$.detalhes.niveis")
                            .value("Um produto tem de ter entre 1 e 3 níveis de venda."));
        }

        @Test
        @DisplayName("rejeita um produto sem níveis")
        void produtoSemNiveis() throws Exception {
            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Sem níveis", "unidadeBase": "unidade",
                                     "niveis": []}"""))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("VALIDACAO"));
        }

        @Test
        @DisplayName("rejeita um nível com fator base zero")
        void fatorBaseZero() throws Exception {
            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeProduto("Fator inválido", "0", """
                                    {"nome": "Caixa", "fatorBase": 0, "precoCompra": 1,
                                     "precoVenda": 2}""")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalhes['niveis[0].fatorBase']")
                            .value("O fator base tem de ser maior do que zero."));
        }

        @Test
        @DisplayName("rejeita dois níveis com o mesmo nome")
        void niveisComNomeRepetido() throws Exception {
            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeProduto("Nomes repetidos", "0", """
                                    {"nome": "Caixa", "fatorBase": 200, "precoCompra": 1,
                                     "precoVenda": 2},
                                    {"nome": "caixa", "fatorBase": 20, "precoCompra": 1,
                                     "precoVenda": 2}""")))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("NIVEIS_INVALIDOS"));
        }

        @Test
        @DisplayName("rejeita um preço de venda negativo")
        void precoNegativo() throws Exception {
            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeProduto("Preço negativo", "0", """
                                    {"nome": "Caixa", "fatorBase": 1, "precoCompra": 1,
                                     "precoVenda": -2}""")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalhes['niveis[0].precoVenda']")
                            .value("O preço de venda não pode ser negativo."));
        }
    }

    @Nested
    @DisplayName("editar e desativar")
    class EditarEDesativar {

        @Test
        @DisplayName("editar mantém o nível existente e atualiza o preço")
        void editarAtualizaPrecoDoNivel() throws Exception {
            JsonNode produto = criarProdutoDeTeste();
            String produtoId = produto.get("id").asText();
            String nivelId = produto.get("niveis").get(0).get("id").asText();

            String corpo = """
                    {
                      "nome": "Cerveja 2M",
                      "unidadeBase": "unidade",
                      "stockMinimo": 24,
                      "niveis": [
                        {"id": "%s", "nome": "Grade", "fatorBase": 24, "precoCompra": 1100,
                         "precoVenda": 1500, "ordem": 2}
                      ]
                    }
                    """.formatted(nivelId);

            mvc.perform(put("/api/products/" + produtoId)
                            .contentType(MediaType.APPLICATION_JSON).content(corpo))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.niveis.length()").value(1))
                    .andExpect(jsonPath("$.niveis[0].id").value(nivelId))
                    .andExpect(jsonPath("$.niveis[0].precoVenda").value(1500.0));
        }

        @Test
        @DisplayName("desativar não apaga: o produto deixa de aparecer na listagem de ativos")
        void desativarEsconderDaListagem() throws Exception {
            JsonNode produto = criarProdutoDeTeste();
            String produtoId = produto.get("id").asText();

            mvc.perform(delete("/api/products/" + produtoId))
                    .andExpect(status().isNoContent());

            mvc.perform(get("/api/products").param("q", "Cerveja 2M"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(0));

            mvc.perform(get("/api/products").param("ativos", "false").param("q", "Cerveja 2M"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.conteudo[0].ativo").value(false));
        }

        @Test
        @DisplayName("reativar devolve o produto ao balcão, com o stock que tinha")
        void reativarDevolveAoBalcao() throws Exception {
            JsonNode produto = criarProdutoDeTeste();
            String produtoId = produto.get("id").asText();
            int stockAntes = produto.get("stockAtual").asInt();

            mvc.perform(delete("/api/products/" + produtoId))
                    .andExpect(status().isNoContent());

            mvc.perform(post("/api/products/" + produtoId + "/reactivate"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(true))
                    // Desativar nunca mexeu nos movimentos: a conta é a de antes.
                    .andExpect(jsonPath("$.stockAtual").value(stockAntes));

            mvc.perform(get("/api/products").param("q", "Cerveja 2M"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1));
        }

        @Test
        @DisplayName("reativar um produto que já está ativo não estraga nada")
        void reativarDuasVezes() throws Exception {
            String produtoId = criarProdutoDeTeste().get("id").asText();

            mvc.perform(post("/api/products/" + produtoId + "/reactivate"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(true));
        }

        @Test
        @DisplayName("reativar um produto que não existe dá 404")
        void reativarInexistente() throws Exception {
            mvc.perform(post("/api/products/" + UUID.randomUUID() + "/reactivate"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
        }

        @Test
        @DisplayName("um produto que não existe dá 404 com mensagem em Português")
        void produtoInexistente() throws Exception {
            mvc.perform(get("/api/products/" + UUID.randomUUID()))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"))
                    .andExpect(jsonPath("$.mensagem").value(
                            org.hamcrest.Matchers.startsWith("Produto não encontrado")));
        }
    }

    // ------------------------------------------------------------------- stock

    @Nested
    @DisplayName("entradas e consulta de stock")
    class Stock {

        @Test
        @DisplayName("uma entrada de 1 caixa aumenta o stock em 200 unidades base")
        void entradaDeUmaCaixa() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();
            String produtoId = produto.get("id").asText();
            String caixaId = produto.get("niveis").get(0).get("id").asText();

            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "produtoId": "%s", "tipo": "entrada",
                                     "nivelId": "%s", "quantidade": 1}
                                    """.formatted(UUID.randomUUID(), produtoId, caixaId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.qtdBase").value(200.0))
                    .andExpect(jsonPath("$.stockAtual").value(200.0));

            mvc.perform(get("/api/products/" + produtoId))
                    .andExpect(jsonPath("$.stockAtual").value(200.0));
        }

        @Test
        @DisplayName("reenviar a mesma entrada não duplica o stock")
        void reenvioNaoDuplica() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();
            String produtoId = produto.get("id").asText();
            String corpo = """
                    {"id": "%s", "produtoId": "%s", "tipo": "entrada", "quantidade": 100}
                    """.formatted(UUID.randomUUID(), produtoId);

            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                    .content(corpo)).andExpect(status().isCreated());
            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                            .content(corpo))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.stockAtual").value(100.0));

            mvc.perform(get("/api/products/" + produtoId))
                    .andExpect(jsonPath("$.stockAtual").value(100.0));
        }

        @Test
        @DisplayName("um ajuste abaixo de zero é rejeitado com mensagem clara")
        void ajusteAbaixoDeZero() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();
            String produtoId = produto.get("id").asText();
            String caixaId = produto.get("niveis").get(0).get("id").asText();

            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "ajuste", "nivelId": "%s",
                                     "quantidade": -1, "nota": "quebra"}
                                    """.formatted(produtoId, caixaId)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("STOCK_INSUFICIENTE"))
                    .andExpect(jsonPath("$.mensagem").value(
                            org.hamcrest.Matchers.containsString("Stock insuficiente para")));
        }

        @Test
        @DisplayName("registar uma venda pelo endpoint de movimentos é rejeitado")
        void vendaNaoPassaPorMovimentos() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();

            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "venda", "quantidade": 1}
                                    """.formatted(produto.get("id").asText())))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("TIPO_NAO_PERMITIDO"));
        }

        @Test
        @DisplayName("a consulta de stock mostra o alerta de stock mínimo")
        void consultaDeStockComAlerta() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();
            String produtoId = produto.get("id").asText();

            // Stock minimo do produto de teste: 40 unidades base.
            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"produtoId": "%s", "tipo": "entrada", "quantidade": 30}
                            """.formatted(produtoId))).andExpect(status().isCreated());

            mvc.perform(get("/api/stock").param("q", "Cigarros SM"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.conteudo[0].stock").value(30.0))
                    .andExpect(jsonPath("$.conteudo[0].stockMinimo").value(40.0))
                    .andExpect(jsonPath("$.conteudo[0].abaixoDoMinimo").value(true));

            mvc.perform(get("/api/stock").param("abaixoDoMinimo", "true").param("q", "Cigarros"))
                    .andExpect(jsonPath("$.total").value(1));
        }

        @Test
        @DisplayName("um tipo de movimento desconhecido dá 400")
        void tipoDesconhecido() throws Exception {
            JsonNode produto = criarProdutoDeCigarros();

            mvc.perform(post("/api/stock/movements").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"produtoId": "%s", "tipo": "roubo", "quantidade": 1}
                                    """.formatted(produto.get("id").asText())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("PEDIDO_INVALIDO"));
        }
    }

    // -------------------------------------------------------------- categorias

    @Nested
    @DisplayName("categorias")
    class Categorias {

        @Test
        @DisplayName("cria uma categoria e associa-a a um produto")
        void criarCategoriaEAssociar() throws Exception {
            MvcResult resultado = mvc.perform(post("/api/categories")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Cerveja\"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.nome").value("Cerveja"))
                    .andReturn();

            String categoriaId = json.readTree(resultado.getResponse().getContentAsString())
                    .get("id").asText();

            mvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Laurentina Preta", "unidadeBase": "unidade",
                                     "categoriaId": "%s",
                                     "niveis": [{"nome": "Grade", "fatorBase": 24,
                                                 "precoCompra": 1000, "precoVenda": 1400}]}
                                    """.formatted(categoriaId)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.categoriaNome").value("Cerveja"));
        }

        @Test
        @DisplayName("rejeita uma categoria repetida")
        void categoriaRepetida() throws Exception {
            mvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"nome\": \"Vinho\"}")).andExpect(status().isCreated());

            mvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"vinho\"}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("CATEGORIA_DUPLICADA"));
        }

        @Test
        @DisplayName("rejeita uma categoria sem nome")
        void categoriaSemNome() throws Exception {
            mvc.perform(post("/api/categories").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"  \"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalhes.nome")
                            .value("O nome da categoria é obrigatório."));
        }
    }

    // ----------------------------------------------------------------- auxilio

    private static String pedidoDeProduto(String nome, String stockInicial, String niveis) {
        return """
                {
                  "nome": "%s",
                  "unidadeBase": "unidade",
                  "stockInicial": %s,
                  "stockMinimo": 0,
                  "niveis": [%s]
                }
                """.formatted(nome, stockInicial, niveis);
    }

    private JsonNode criarProdutoDeTeste() throws Exception {
        MvcResult resultado = mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(pedidoDeProduto("Cerveja 2M", "0", """
                                {"nome": "Grade", "fatorBase": 24, "precoCompra": 1000,
                                 "precoVenda": 1400, "ordem": 2}""")))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode produto = json.readTree(resultado.getResponse().getContentAsString());
        assertThat(produto.get("id").asText()).isNotBlank();
        return produto;
    }

    private JsonNode criarProdutoDeCigarros() throws Exception {
        MvcResult resultado = mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nome": "Cigarros SM",
                                  "unidadeBase": "unidade",
                                  "stockInicial": 0,
                                  "stockMinimo": 40,
                                  "niveis": [
                                    {"nome": "Caixa", "fatorBase": 200, "precoCompra": 7000,
                                     "precoVenda": 8000, "ordem": 3},
                                    {"nome": "Unidade", "fatorBase": 1, "precoCompra": 35,
                                     "precoVenda": 50, "ordem": 1}
                                  ]
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        return json.readTree(resultado.getResponse().getContentAsString());
    }
}
