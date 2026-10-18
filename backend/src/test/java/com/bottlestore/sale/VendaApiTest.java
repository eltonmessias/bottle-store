package com.bottlestore.sale;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.suporte.TesteApiBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Fluxo completo de venda contra um Postgres real: venda baixa o stock,
 * cancelamento repoe, reenvio nao duplica.
 */
@DisplayName("API de vendas")
class VendaApiTest extends TesteApiBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    private String produtoId;
    private String caixaId;
    private String unidadeId;

    /**
     * Produto de teste: Cigarros SM com dois niveis — Caixa (200 unidades,
     * compra 7000, venda 8000) e Unidade (compra 35, venda 50) — e 1000
     * unidades base em stock.
     */
    @BeforeEach
    void criarProdutoComStock() throws Exception {
        MvcResult resultado = mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nome": "Cigarros SM",
                                  "unidadeBase": "unidade",
                                  "stockInicial": 1000,
                                  "stockMinimo": 100,
                                  "niveis": [
                                    {"nome": "Caixa", "fatorBase": 200, "precoCompra": 7000,
                                     "precoVenda": 8000, "ordem": 2},
                                    {"nome": "Unidade", "fatorBase": 1, "precoCompra": 35,
                                     "precoVenda": 50, "ordem": 1}
                                  ]
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode produto = json.readTree(resultado.getResponse().getContentAsString());
        produtoId = produto.get("id").asText();
        caixaId = produto.get("niveis").get(0).get("id").asText();
        unidadeId = produto.get("niveis").get(1).get("id").asText();
    }

    private String pedidoDeVenda(String id, String itens, String desconto, String forma,
            String recebido) {
        return """
                {
                  "id": "%s",
                  "itens": [%s],
                  "desconto": %s,
                  "formaPagamento": "%s",
                  "valorRecebido": %s
                }
                """.formatted(id, itens, desconto, forma, recebido);
    }

    private String linha(String nivelId, String quantidade) {
        return """
                {"produtoId": "%s", "nivelId": "%s", "quantidade": %s}"""
                .formatted(produtoId, nivelId, quantidade);
    }

    private void esperarStockDe(double esperado) throws Exception {
        mvc.perform(get("/api/products/" + produtoId))
                .andExpect(jsonPath("$.stockAtual").value(esperado));
    }

    // -------------------------------------------------------------- venda feliz

    @Nested
    @DisplayName("registar venda")
    class RegistarVenda {

        @Test
        @DisplayName("vender 1 caixa baixa o stock em 200 unidades base")
        void vendaBaixaOStock() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(caixaId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.total").value(8000.0))
                    .andExpect(jsonPath("$.estado").value("ativa"))
                    .andExpect(jsonPath("$.itens[0].nivelNome").value("Caixa"))
                    .andExpect(jsonPath("$.itens[0].fatorBase").value(200.0))
                    .andExpect(jsonPath("$.lucro").value(1000.0));

            esperarStockDe(800.0);
        }

        @Test
        @DisplayName("em dinheiro, devolve o troco no recibo")
        void vendaComTroco() throws Exception {
            // 3 caixas = 24 000, desconto 1 000 -> total 23 000, recebido 25 000
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(caixaId, "3"), "1000", "dinheiro", "25000")))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.subtotal").value(24000.0))
                    .andExpect(jsonPath("$.desconto").value(1000.0))
                    .andExpect(jsonPath("$.total").value(23000.0))
                    .andExpect(jsonPath("$.troco").value(2000.0))
                    .andExpect(jsonPath("$.formaPagamentoNome").value("Dinheiro"))
                    // Lucro: 3 x (8000-7000) - 1000 = 2000
                    .andExpect(jsonPath("$.lucro").value(2000.0));

            esperarStockDe(400.0);
        }

        @Test
        @DisplayName("todas as formas de pagamento do MVP são registadas")
        void todasAsFormasDePagamento() throws Exception {
            String[][] formas = {
                {"dinheiro", "Dinheiro"}, {"mpesa", "M-Pesa"},
                {"emola", "e-Mola"}, {"cartao", "Cartão"}
            };
            for (String[] forma : formas) {
                mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                                .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                        linha(unidadeId, "1"), "0", forma[0], "1000")))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.formaPagamento").value(forma[0]))
                        .andExpect(jsonPath("$.formaPagamentoNome").value(forma[1]));
            }

            esperarStockDe(996.0);
        }

        @Test
        @DisplayName("vender dois níveis na mesma venda soma as linhas")
        void vendaComDoisNiveis() throws Exception {
            // 1 caixa (8000) + 4 unidades (200) = 8200
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(caixaId, "1") + "," + linha(unidadeId, "4"),
                                    "0", "emola", "null")))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.total").value(8200.0))
                    .andExpect(jsonPath("$.itens.length()").value(2));

            // 1000 - 200 - 4
            esperarStockDe(796.0);
        }
    }

    // ------------------------------------------------------------ stock e erros

    @Nested
    @DisplayName("recusas")
    class Recusas {

        @Test
        @DisplayName("vender acima do stock é rejeitado e não mexe no stock")
        void vendaAcimaDoStock() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(caixaId, "6"), "0", "mpesa", "null")))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("STOCK_INSUFICIENTE"))
                    .andExpect(jsonPath("$.mensagem").value(Matchers.allOf(
                            Matchers.containsString("Stock insuficiente para Cigarros SM"),
                            Matchers.containsString("existem 1000 unidade"),
                            Matchers.containsString("pedidas 1200"))));

            esperarStockDe(1000.0);
        }

        @Test
        @DisplayName("em dinheiro, valor recebido abaixo do total é rejeitado")
        void valorRecebidoInsuficiente() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(caixaId, "1"), "0", "dinheiro", "100")))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("VALOR_RECEBIDO_INSUFICIENTE"));

            esperarStockDe(1000.0);
        }

        @Test
        @DisplayName("uma venda sem itens é rejeitada")
        void vendaSemItens() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "itens": [], "formaPagamento": "mpesa"}
                                    """.formatted(UUID.randomUUID())))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                    .andExpect(jsonPath("$.detalhes.itens")
                            .value("A venda tem de ter pelo menos um item."));
        }

        @Test
        @DisplayName("uma quantidade zero é rejeitada")
        void quantidadeZero() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(unidadeId, "0"), "0", "mpesa", "null")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalhes['itens[0].quantidade']")
                            .value("A quantidade tem de ser maior do que zero."));
        }

        @Test
        @DisplayName("uma forma de pagamento desconhecida é rejeitada")
        void formaDePagamentoDesconhecida() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(unidadeId, "1"), "0", "bitcoin", "null")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("PEDIDO_INVALIDO"));
        }

        @Test
        @DisplayName("vender um produto desativado é rejeitado")
        void produtoDesativado() throws Exception {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                            .delete("/api/products/" + produtoId))
                    .andExpect(status().isNoContent());

            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(UUID.randomUUID().toString(),
                                    linha(unidadeId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PRODUTO_DESATIVADO"));
        }

        @Test
        @DisplayName("remover um nível já usado numa venda é rejeitado")
        void nivelUsadoNaoSeRemove() throws Exception {
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                    .content(pedidoDeVenda(UUID.randomUUID().toString(),
                            linha(caixaId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isCreated());

            // Tenta editar o produto deixando de fora o nível Caixa, que já foi vendido.
            mvc.perform(put("/api/products/" + produtoId)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "nome": "Cigarros SM",
                                      "unidadeBase": "unidade",
                                      "stockMinimo": 100,
                                      "niveis": [
                                        {"id": "%s", "nome": "Unidade", "fatorBase": 1,
                                         "precoCompra": 35, "precoVenda": 55, "ordem": 1}
                                      ]
                                    }
                                    """.formatted(unidadeId)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("NIVEL_EM_USO"));
        }
    }

    // ------------------------------------------------------------- cancelamento

    @Nested
    @DisplayName("cancelamento")
    class Cancelamento {

        @Test
        @DisplayName("cancelar repõe o stock e marca a venda como cancelada")
        void cancelarRepoeOStock() throws Exception {
            String vendaId = UUID.randomUUID().toString();
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(vendaId,
                                    linha(caixaId, "2") + "," + linha(unidadeId, "10"),
                                    "0", "mpesa", "null")))
                    .andExpect(status().isCreated());
            esperarStockDe(590.0);

            mvc.perform(post("/api/sales/" + vendaId + "/cancel"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("cancelada"))
                    .andExpect(jsonPath("$.lucro").value(0.0));

            esperarStockDe(1000.0);
        }

        @Test
        @DisplayName("cancelar duas vezes não repõe o stock duas vezes")
        void cancelarDuasVezes() throws Exception {
            String vendaId = UUID.randomUUID().toString();
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                    .content(pedidoDeVenda(vendaId, linha(caixaId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isCreated());

            mvc.perform(post("/api/sales/" + vendaId + "/cancel")).andExpect(status().isOk());
            mvc.perform(post("/api/sales/" + vendaId + "/cancel"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("cancelada"));

            esperarStockDe(1000.0);
        }

        @Test
        @DisplayName("cancelar uma venda que não existe dá 404")
        void cancelarVendaInexistente() throws Exception {
            mvc.perform(post("/api/sales/" + UUID.randomUUID() + "/cancel"))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
        }

        @Test
        @DisplayName("a venda cancelada continua no histórico")
        void vendaCanceladaFicaNoHistorico() throws Exception {
            String vendaId = UUID.randomUUID().toString();
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                    .content(pedidoDeVenda(vendaId, linha(caixaId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isCreated());
            mvc.perform(post("/api/sales/" + vendaId + "/cancel")).andExpect(status().isOk());

            mvc.perform(get("/api/sales").param("estado", "cancelada"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.conteudo[0].id").value(vendaId));
        }
    }

    // ------------------------------------------------------------ idempotencia

    @Nested
    @DisplayName("idempotência do reenvio offline")
    class Idempotencia {

        @Test
        @DisplayName("reenviar a mesma venda não duplica nem baixa o stock outra vez")
        void reenvioNaoDuplica() throws Exception {
            String vendaId = UUID.randomUUID().toString();
            String corpo = pedidoDeVenda(vendaId, linha(caixaId, "1"), "0", "mpesa", "null");

            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON).content(corpo))
                    .andExpect(status().isCreated());
            esperarStockDe(800.0);

            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON).content(corpo))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.id").value(vendaId))
                    .andExpect(jsonPath("$.total").value(8000.0));

            esperarStockDe(800.0);
            mvc.perform(get("/api/sales"))
                    .andExpect(jsonPath("$.total").value(1));
        }

        @Test
        @DisplayName("duas vendas de dispositivos diferentes somam no stock")
        void duasVendasDeDispositivosDiferentes() throws Exception {
            // Simula duas vendas criadas offline em dispositivos diferentes.
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                    .content(pedidoDeVenda(UUID.randomUUID().toString(),
                            linha(caixaId, "1"), "0", "mpesa", "null")))
                    .andExpect(status().isCreated());
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                    .content(pedidoDeVenda(UUID.randomUUID().toString(),
                            linha(unidadeId, "25"), "0", "dinheiro", "2000")))
                    .andExpect(status().isCreated());

            // 1000 - 200 - 25
            esperarStockDe(775.0);
            mvc.perform(get("/api/sales")).andExpect(jsonPath("$.total").value(2));
        }
    }

    // -------------------------------------------------------------- resumo

    @Nested
    @DisplayName("resumo do período")
    class Resumo {

        /** Regista uma venda de uma unidade (50 MT) e devolve o id. */
        private String venderUmaUnidade() throws Exception {
            String id = UUID.randomUUID().toString();
            mvc.perform(post("/api/sales")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(pedidoDeVenda(id, linha(unidadeId, "1"), "0",
                                    "dinheiro", "50")))
                    .andExpect(status().isCreated());
            return id;
        }

        @Test
        @DisplayName("conta o período inteiro, não só a página que se está a ver")
        void contaOPeriodoInteiro() throws Exception {
            venderUmaUnidade();
            venderUmaUnidade();
            venderUmaUnidade();

            mvc.perform(get("/api/sales/summary"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.vendas").value(3))
                    .andExpect(jsonPath("$.recebido").value(150.00))
                    .andExpect(jsonPath("$.vendaMedia").value(50.00))
                    .andExpect(jsonPath("$.canceladas").value(0));
        }

        @Test
        @DisplayName("a venda cancelada sai do recebido e conta à parte")
        void canceladaSaiDoRecebido() throws Exception {
            venderUmaUnidade();
            String cancelada = venderUmaUnidade();
            mvc.perform(post("/api/sales/" + cancelada + "/cancel"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/sales/summary"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.vendas").value(1))
                    .andExpect(jsonPath("$.recebido").value(50.00))
                    .andExpect(jsonPath("$.canceladas").value(1));
        }

        @Test
        @DisplayName("sem vendas, dá zeros em vez de rebentar")
        void semVendas() throws Exception {
            mvc.perform(get("/api/sales/summary"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.vendas").value(0))
                    .andExpect(jsonPath("$.recebido").value(0))
                    .andExpect(jsonPath("$.vendaMedia").value(0))
                    .andExpect(jsonPath("$.canceladas").value(0));
        }

        @Test
        @DisplayName("um período antigo não traz as vendas de hoje")
        void outroPeriodo() throws Exception {
            venderUmaUnidade();

            mvc.perform(get("/api/sales/summary")
                            .param("de", "2020-01-01").param("ate", "2020-01-31"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.vendas").value(0))
                    .andExpect(jsonPath("$.recebido").value(0));
        }
    }
}
