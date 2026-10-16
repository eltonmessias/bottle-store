package com.bottlestore.report;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.TesteIntegracaoBase;
import com.bottlestore.common.Datas;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

/**
 * Relatorios contra um Postgres real, com contas que se conferem a mao.
 *
 * <p>Produto de teste: Cigarros SM, 1000 unidades base em stock, niveis Caixa
 * (200 unidades, compra 7000, venda 8000) e Unidade (compra 35, venda 50).
 */
@AutoConfigureMockMvc
@Transactional
@DisplayName("API de relatórios")
class RelatorioApiTest extends TesteIntegracaoBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    private String produtoId;
    private String caixaId;
    private String unidadeId;
    private final String hoje = LocalDate.now(Datas.FUSO_DO_NEGOCIO).toString();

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

    private String vender(String nivelId, String quantidade, String desconto, String forma)
            throws Exception {
        String vendaId = UUID.randomUUID().toString();
        mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "%s",
                                  "itens": [{"produtoId": "%s", "nivelId": "%s",
                                             "quantidade": %s}],
                                  "desconto": %s,
                                  "formaPagamento": "%s",
                                  "valorRecebido": 100000
                                }
                                """.formatted(vendaId, produtoId, nivelId, quantidade, desconto,
                                forma)))
                .andExpect(status().isCreated());
        return vendaId;
    }

    // ---------------------------------------------------------- diario

    @Nested
    @DisplayName("relatório diário")
    class Diario {

        @Test
        @DisplayName("receita e lucro do dia estão corretos")
        void receitaELucroDoDia() throws Exception {
            // 2 caixas: receita 16 000, lucro 2 000
            vender(caixaId, "2", "0", "mpesa");
            // 10 unidades: receita 500, lucro 150
            vender(unidadeId, "10", "0", "dinheiro");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.dias.length()").value(1))
                    .andExpect(jsonPath("$.dias[0].dia").value(hoje))
                    .andExpect(jsonPath("$.dias[0].vendas").value(2))
                    .andExpect(jsonPath("$.dias[0].receita").value(16500.0))
                    .andExpect(jsonPath("$.dias[0].lucro").value(2150.0))
                    .andExpect(jsonPath("$.totais.vendas").value(2))
                    .andExpect(jsonPath("$.totais.receita").value(16500.0))
                    .andExpect(jsonPath("$.totais.lucro").value(2150.0));
        }

        @Test
        @DisplayName("o desconto reduz a receita e o lucro")
        void descontoReduzReceitaELucro() throws Exception {
            // 1 caixa com 500 de desconto: receita 7 500, lucro 1 000 - 500 = 500
            vender(caixaId, "1", "500", "mpesa");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.dias[0].receita").value(7500.0))
                    .andExpect(jsonPath("$.dias[0].desconto").value(500.0))
                    .andExpect(jsonPath("$.dias[0].lucro").value(500.0));
        }

        @Test
        @DisplayName("uma venda cancelada deixa de contar")
        void vendaCanceladaNaoConta() throws Exception {
            vender(caixaId, "1", "0", "mpesa");
            String cancelada = vender(caixaId, "1", "0", "mpesa");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.totais.receita").value(16000.0));

            mvc.perform(post("/api/sales/" + cancelada + "/cancel"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.totais.vendas").value(1))
                    .andExpect(jsonPath("$.totais.receita").value(8000.0))
                    .andExpect(jsonPath("$.totais.lucro").value(1000.0));
        }

        @Test
        @DisplayName("as quatro formas de pagamento aparecem no relatório")
        void formasDePagamentoNoRelatorio() throws Exception {
            vender(unidadeId, "1", "0", "dinheiro");
            vender(unidadeId, "2", "0", "mpesa");
            vender(unidadeId, "3", "0", "emola");
            vender(unidadeId, "4", "0", "cartao");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.porFormaPagamento.length()").value(4))
                    .andExpect(jsonPath("$.porFormaPagamento[*].formaPagamento",
                            Matchers.containsInAnyOrder(
                                    "dinheiro", "mpesa", "emola", "cartao")))
                    .andExpect(jsonPath("$.porFormaPagamento[*].nome",
                            Matchers.hasItem("M-Pesa")))
                    // cartao: 4 unidades x 50 = 200, a maior receita
                    .andExpect(jsonPath("$.porFormaPagamento[0].formaPagamento")
                            .value("cartao"))
                    .andExpect(jsonPath("$.porFormaPagamento[0].receita").value(200.0));
        }

        @Test
        @DisplayName("um dia sem vendas devolve totais a zero")
        void diaSemVendas() throws Exception {
            mvc.perform(get("/api/reports/daily").param("de", "2020-01-01"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.dias.length()").value(0))
                    .andExpect(jsonPath("$.totais.vendas").value(0))
                    .andExpect(jsonPath("$.totais.receita").value(0))
                    .andExpect(jsonPath("$.totais.lucro").value(0));
        }

        @Test
        @DisplayName("uma data final anterior à inicial é rejeitada")
        void intervaloInvertido() throws Exception {
            mvc.perform(get("/api/reports/daily")
                            .param("de", "2026-10-10").param("ate", "2026-10-01"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("INTERVALO_INVALIDO"));
        }
    }

    // ------------------------------------------------------ mais vendidos

    @Nested
    @DisplayName("produtos mais vendidos")
    class MaisVendidos {

        @Test
        @DisplayName("ordena por unidades base vendidas")
        void ordenaPorUnidadesBase() throws Exception {
            // Segundo produto, vendido a unidade.
            MvcResult outro = mvc.perform(post("/api/products")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Cerveja 2M", "unidadeBase": "unidade",
                                     "stockInicial": 500, "stockMinimo": 0,
                                     "niveis": [{"nome": "Unidade", "fatorBase": 1,
                                                 "precoCompra": 60, "precoVenda": 90}]}
                                    """))
                    .andExpect(status().isCreated())
                    .andReturn();
            JsonNode cerveja = json.readTree(outro.getResponse().getContentAsString());

            // Cigarros: 1 caixa = 200 unidades base.
            vender(caixaId, "1", "0", "mpesa");
            // Cerveja: 50 unidades base.
            mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 50}],
                                     "desconto": 0, "formaPagamento": "mpesa"}
                                    """.formatted(UUID.randomUUID(),
                                    cerveja.get("id").asText(),
                                    cerveja.get("niveis").get(0).get("id").asText())))
                    .andExpect(status().isCreated());

            mvc.perform(get("/api/reports/top-products"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(2))
                    .andExpect(jsonPath("$[0].nome").value("Cigarros SM"))
                    .andExpect(jsonPath("$[0].unidadesBase").value(200.0))
                    .andExpect(jsonPath("$[0].receita").value(8000.0))
                    .andExpect(jsonPath("$[0].lucro").value(1000.0))
                    .andExpect(jsonPath("$[1].nome").value("Cerveja 2M"))
                    .andExpect(jsonPath("$[1].unidadesBase").value(50.0))
                    // 50 x (90-60)
                    .andExpect(jsonPath("$[1].lucro").value(1500.0));
        }

        @Test
        @DisplayName("o limite é respeitado")
        void limiteRespeitado() throws Exception {
            vender(caixaId, "1", "0", "mpesa");

            mvc.perform(get("/api/reports/top-products").param("limite", "1"))
                    .andExpect(jsonPath("$.length()").value(1));
        }

        @Test
        @DisplayName("um limite fora do permitido é rejeitado")
        void limiteInvalido() throws Exception {
            mvc.perform(get("/api/reports/top-products").param("limite", "0"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.codigo").value("VALIDACAO"));
        }
    }

    // ------------------------------------------------------ valor do stock

    @Nested
    @DisplayName("valor do stock")
    class ValorDoStock {

        @Test
        @DisplayName("usa o custo da caixa e o preço de balcão por unidade base")
        void valorAoCustoEAVenda() throws Exception {
            // 1000 unidades em stock. Custo por unidade = 7000/200 = 35.
            // Venda por unidade = 50 (nível de balcão).
            mvc.perform(get("/api/reports/stock-value"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalDeCusto").value(35000.0))
                    .andExpect(jsonPath("$.totalDeVenda").value(50000.0))
                    .andExpect(jsonPath("$.produtos.conteudo[0].nome").value("Cigarros SM"))
                    .andExpect(jsonPath("$.produtos.conteudo[0].stock").value(1000.0))
                    .andExpect(jsonPath("$.produtos.conteudo[0].custoUnitario").value(35.0))
                    .andExpect(jsonPath("$.produtos.conteudo[0].valorDeCusto").value(35000.0));
        }

        @Test
        @DisplayName("uma venda baixa o valor do stock")
        void vendaBaixaOValor() throws Exception {
            vender(caixaId, "1", "0", "mpesa");

            // 800 unidades x 35
            mvc.perform(get("/api/reports/stock-value"))
                    .andExpect(jsonPath("$.totalDeCusto").value(28000.0));
        }

        @Test
        @DisplayName("produtos desativados ficam fora por omissão")
        void desativadosFicamFora() throws Exception {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .delete("/api/products/" + produtoId)).andExpect(status().isNoContent());

            mvc.perform(get("/api/reports/stock-value"))
                    .andExpect(jsonPath("$.totalDeCusto").value(0))
                    .andExpect(jsonPath("$.produtos.total").value(0));

            mvc.perform(get("/api/reports/stock-value").param("ativos", "false"))
                    .andExpect(jsonPath("$.totalDeCusto").value(35000.0));
        }
    }

    // ---------------------------------------------------------- export CSV

    @Nested
    @DisplayName("export CSV")
    class ExportCsv {

        @Test
        @DisplayName("descarrega um ficheiro válido com uma linha por item")
        void ficheiroValido() throws Exception {
            vender(caixaId, "2", "100", "dinheiro");
            vender(unidadeId, "3", "0", "mpesa");

            MvcResult resultado = mvc.perform(get("/api/reports/export.csv"))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith("text/csv"))
                    .andExpect(header().string("Content-Disposition",
                            Matchers.containsString("attachment")))
                    .andExpect(header().string("Content-Disposition",
                            Matchers.containsString("vendas-" + hoje + ".csv")))
                    .andReturn();

            String csv = new String(resultado.getResponse().getContentAsByteArray(),
                    StandardCharsets.UTF_8);

            // Cabeçalho + 2 linhas de dados.
            org.assertj.core.api.Assertions.assertThat(csv.split("\r\n")).hasSize(3);
            org.assertj.core.api.Assertions.assertThat(csv)
                    .contains("Preço de venda")
                    .contains("Cigarros SM;Caixa")
                    // 2 caixas: total da linha 16 000, lucro 2 000, desconto da venda 100
                    .contains("16000,00;2000,00;100,00")
                    .contains("Dinheiro")
                    .contains("M-Pesa");
        }

        @Test
        @DisplayName("as vendas canceladas aparecem com o estado")
        void canceladasAparecemComEstado() throws Exception {
            String vendaId = vender(caixaId, "1", "0", "mpesa");
            mvc.perform(post("/api/sales/" + vendaId + "/cancel")).andExpect(status().isOk());

            MvcResult resultado = mvc.perform(get("/api/reports/export.csv"))
                    .andExpect(status().isOk())
                    .andReturn();

            String csv = new String(resultado.getResponse().getContentAsByteArray(),
                    StandardCharsets.UTF_8);
            org.assertj.core.api.Assertions.assertThat(csv).contains(";cancelada;");
        }

        @Test
        @DisplayName("sem vendas, devolve só o cabeçalho")
        void semVendasSoCabecalho() throws Exception {
            MvcResult resultado = mvc.perform(get("/api/reports/export.csv")
                            .param("de", "2020-01-01"))
                    .andExpect(status().isOk())
                    .andReturn();

            String csv = new String(resultado.getResponse().getContentAsByteArray(),
                    StandardCharsets.UTF_8);
            org.assertj.core.api.Assertions.assertThat(csv.split("\r\n")).hasSize(1);
        }
    }
}
