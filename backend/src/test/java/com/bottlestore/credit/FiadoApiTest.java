package com.bottlestore.credit;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.suporte.TesteApiBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/**
 * O fiado de ponta a ponta: vender a credito, ver a divida, receber.
 *
 * <p>As tres decisoes da loja estao verificadas aqui: qualquer pessoa ao
 * balcao pode fiar, nao ha limite de divida, e a venda fiada so conta na
 * receita quando o cliente paga.
 */
@DisplayName("API do fiado")
class FiadoApiTest extends TesteApiBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    private String clienteId;
    private String produtoId;
    private String unidadeId;

    /** Um cliente e um produto de 50 MT a unidade (compra 35, lucro 15). */
    @BeforeEach
    void prepararLoja() throws Exception {
        clienteId = json.readTree(mvc.perform(post("/api/customers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nome\": \"Sr. Alberto\", \"telefone\": \"84 123 4567\"}"))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
                .get("id").asText();

        JsonNode produto = json.readTree(mvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nome": "Cigarros SM", "unidadeBase": "unidade",
                                 "stockInicial": 1000, "stockMinimo": 0,
                                 "niveis": [{"nome": "Unidade", "fatorBase": 1,
                                             "precoCompra": 35, "precoVenda": 50}]}
                                """))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString());

        produtoId = produto.get("id").asText();
        unidadeId = produto.get("niveis").get(0).get("id").asText();
    }

    /** Vende {@code quantidade} unidades fiado e devolve o id da venda. */
    private String fiar(int quantidade) throws Exception {
        String id = UUID.randomUUID().toString();
        mvc.perform(post("/api/sales")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id": "%s", "clienteId": "%s",
                                 "itens": [{"produtoId": "%s", "nivelId": "%s",
                                            "quantidade": %d}],
                                 "desconto": 0, "formaPagamento": "fiado"}
                                """.formatted(id, clienteId, produtoId, unidadeId, quantidade)))
                .andExpect(status().isCreated());
        return id;
    }

    private void receber(String vendaId, String valor) throws Exception {
        mvc.perform(post("/api/credit/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id": "%s", "vendaId": "%s", "valor": %s,
                                 "formaPagamento": "dinheiro"}
                                """.formatted(UUID.randomUUID(), vendaId, valor)))
                .andExpect(status().isCreated());
    }

    @Nested
    @DisplayName("vender fiado")
    class VenderFiado {

        @Test
        @DisplayName("a venda fica em nome do cliente e o stock sai na mesma")
        void vendaFicaEmNomeDoCliente() throws Exception {
            String vendaId = fiar(10);

            mvc.perform(get("/api/sales/" + vendaId))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.formaPagamento").value("fiado"))
                    .andExpect(jsonPath("$.clienteId").value(clienteId))
                    .andExpect(jsonPath("$.total").value(500.00));

            // A mercadoria saiu: o que fica por entrar é o dinheiro.
            mvc.perform(get("/api/products/" + produtoId))
                    .andExpect(jsonPath("$.stockAtual").value(990));
        }

        @Test
        @DisplayName("fiar sem dizer a quem é recusado")
        void fiarSemCliente() throws Exception {
            mvc.perform(post("/api/sales")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 1}],
                                     "desconto": 0, "formaPagamento": "fiado"}
                                    """.formatted(UUID.randomUUID(), produtoId, unidadeId)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("FIADO_SEM_CLIENTE"));
        }

        @Test
        @DisplayName("não há limite: a dívida cresce e vê-se na ficha")
        void semLimite() throws Exception {
            fiar(10);
            fiar(10);
            fiar(10);

            mvc.perform(get("/api/credit/debts"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].nome").value("Sr. Alberto"))
                    .andExpect(jsonPath("$[0].emDivida").value(1500.00))
                    .andExpect(jsonPath("$[0].vendas").value(3));
        }
    }

    @Nested
    @DisplayName("receber")
    class Receber {

        @Test
        @DisplayName("receber tudo salda a dívida")
        void receberTudo() throws Exception {
            String vendaId = fiar(10);
            receber(vendaId, "500.00");

            mvc.perform(get("/api/credit/debts"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$").isEmpty());
        }

        @Test
        @DisplayName("receber metade deixa metade por receber")
        void receberMetade() throws Exception {
            String vendaId = fiar(10);
            receber(vendaId, "200.00");

            mvc.perform(get("/api/credit/customers/" + clienteId))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].total").value(500.00))
                    .andExpect(jsonPath("$[0].recebido").value(200.00))
                    .andExpect(jsonPath("$[0].emDivida").value(300.00))
                    .andExpect(jsonPath("$[0].recebimentos.length()").value(1));
        }

        @Test
        @DisplayName("não se recebe mais do que o que se deve")
        void receberAMais() throws Exception {
            String vendaId = fiar(10);

            mvc.perform(post("/api/credit/payments")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "vendaId": "%s", "valor": 600.00,
                                     "formaPagamento": "dinheiro"}
                                    """.formatted(UUID.randomUUID(), vendaId)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("RECEBIMENTO_A_MAIS"));
        }

        @Test
        @DisplayName("reenviar o mesmo recebimento não cobra duas vezes")
        void recebimentoIdempotente() throws Exception {
            String vendaId = fiar(10);
            String recebimentoId = UUID.randomUUID().toString();
            String corpo = """
                    {"id": "%s", "vendaId": "%s", "valor": 200.00,
                     "formaPagamento": "dinheiro"}
                    """.formatted(recebimentoId, vendaId);

            mvc.perform(post("/api/credit/payments")
                    .contentType(MediaType.APPLICATION_JSON).content(corpo))
                    .andExpect(status().isCreated());
            mvc.perform(post("/api/credit/payments")
                    .contentType(MediaType.APPLICATION_JSON).content(corpo))
                    .andExpect(status().isCreated());

            mvc.perform(get("/api/credit/customers/" + clienteId))
                    .andExpect(jsonPath("$[0].emDivida").value(300.00));
        }

        @Test
        @DisplayName("não se recebe de uma venda que foi paga na altura")
        void vendaNaoEFiada() throws Exception {
            String vendaId = UUID.randomUUID().toString();
            mvc.perform(post("/api/sales")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 1}],
                                     "desconto": 0, "formaPagamento": "mpesa"}
                                    """.formatted(vendaId, produtoId, unidadeId)))
                    .andExpect(status().isCreated());

            mvc.perform(post("/api/credit/payments")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s", "vendaId": "%s", "valor": 10.00,
                                     "formaPagamento": "dinheiro"}
                                    """.formatted(UUID.randomUUID(), vendaId)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("VENDA_NAO_E_FIADA"));
        }

        @Test
        @DisplayName("cancelar a venda fiada faz a dívida desaparecer")
        void cancelarApagaADivida() throws Exception {
            String vendaId = fiar(10);

            mvc.perform(post("/api/sales/" + vendaId + "/cancel"))
                    .andExpect(status().isOk());

            mvc.perform(get("/api/credit/debts"))
                    .andExpect(jsonPath("$").isEmpty());
        }
    }

    @Nested
    @DisplayName("nos relatórios")
    class NosRelatorios {

        @Test
        @DisplayName("a venda fiada não conta na receita do dia em que se vendeu")
        void fiadoNaoContaAoVender() throws Exception {
            fiar(10);

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totais.receita").value(0))
                    .andExpect(jsonPath("$.totais.lucro").value(0));
        }

        @Test
        @DisplayName("conta quando o cliente paga, e só a parte que pagou")
        void contaAoReceber() throws Exception {
            String vendaId = fiar(10);
            // Venda de 500, lucro 150. Recebidos 200 — dois quintos de ambos.
            receber(vendaId, "200.00");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totais.receita").value(200.00))
                    .andExpect(jsonPath("$.totais.lucro").value(60.00));
        }

        @Test
        @DisplayName("recebido tudo, conta tudo")
        void recebidoTudoContaTudo() throws Exception {
            String vendaId = fiar(10);
            receber(vendaId, "500.00");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.totais.receita").value(500.00))
                    .andExpect(jsonPath("$.totais.lucro").value(150.00));
        }

        @Test
        @DisplayName("a forma de pagamento é a de quem pagou, não a da venda")
        void formaDePagamentoDoRecebimento() throws Exception {
            String vendaId = fiar(10);
            receber(vendaId, "500.00");

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.porFormaPagamento[0].formaPagamento")
                            .value("dinheiro"))
                    .andExpect(jsonPath("$.porFormaPagamento[0].receita").value(500.00));
        }

        @Test
        @DisplayName("a venda paga na altura continua a contar no dia em que se vendeu")
        void vendaAProntoNaoMuda() throws Exception {
            mvc.perform(post("/api/sales")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"id": "%s",
                                     "itens": [{"produtoId": "%s", "nivelId": "%s",
                                                "quantidade": 10}],
                                     "desconto": 0, "formaPagamento": "mpesa"}
                                    """.formatted(UUID.randomUUID(), produtoId, unidadeId)))
                    .andExpect(status().isCreated());

            mvc.perform(get("/api/reports/daily"))
                    .andExpect(jsonPath("$.totais.receita").value(500.00))
                    .andExpect(jsonPath("$.totais.lucro").value(150.00));
        }
    }
}
