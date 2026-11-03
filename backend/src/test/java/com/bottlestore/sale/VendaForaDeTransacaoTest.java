package com.bottlestore.sale;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.TesteIntegracaoBase;
import com.bottlestore.suporte.TesteApiBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Os mesmos pedidos, mas SEM a transacao de teste aberta a volta.
 *
 * <p>Os outros testes de API correm dentro de uma transacao que so fecha no
 * fim do teste — e isso mantem a sessao do Hibernate aberta, pelo que o
 * carregamento tardio funciona mesmo quando, na vida real, ja nao funcionaria.
 * Esta classe corre como a aplicacao a serio: cada pedido abre e fecha a sua
 * transacao, e tudo o que for lido depois disso tem de ja estar carregado.
 *
 * <p>Como nao ha rollback, a base e limpa antes de cada teste.
 */
@AutoConfigureMockMvc
@Import(TesteApiBase.TokenPorOmissao.class)
@DisplayName("API de vendas fora da transação de teste")
class VendaForaDeTransacaoTest extends TesteIntegracaoBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private com.bottlestore.auth.PerfilRepository perfis;

    private String produtoId;
    private String caixaId;

    /** Sem rollback, esta classe limpa o que grava — antes e depois. */
    private void limparBase() {
        jdbc.execute("""
                truncate table sale_items, sales, stock_movements, sale_units,
                               products, categories, users restart identity cascade
                """);
    }

    @AfterEach
    void arrumar() {
        limparBase();
    }

    @BeforeEach
    void prepararBase() throws Exception {
        limparBase();

        // O truncate acima leva o dono com ele, e sem dono nenhum pedido passa
        // da autenticacao -- o registo automatico que o criava desapareceu.
        perfis.saveAndFlush(new com.bottlestore.auth.Perfil(
                TesteApiBase.ID_DO_DONO, LOJA_DE_TESTE, "Dona Maria",
                com.bottlestore.auth.PapelUtilizador.DONO));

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
    }

    private String registarVenda() throws Exception {
        String vendaId = UUID.randomUUID().toString();
        mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "id": "%s",
                                  "itens": [{"produtoId": "%s", "nivelId": "%s",
                                             "quantidade": 1}],
                                  "desconto": 0,
                                  "formaPagamento": "dinheiro",
                                  "valorRecebido": 10000
                                }
                                """.formatted(vendaId, produtoId, caixaId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.total").value(8000.0))
                .andExpect(jsonPath("$.itens[0].produtoNome").value("Cigarros SM"))
                .andExpect(jsonPath("$.itens[0].nivelNome").value("Caixa"))
                .andExpect(jsonPath("$.troco").value(2000.0))
                // O recibo mostra a data: se vier vazia, o ecrã rebenta.
                .andExpect(jsonPath("$.criadoEm").exists());
        return vendaId;
    }

    @Test
    @DisplayName("registar uma venda devolve o recibo completo")
    void registarVendaDevolveRecibo() throws Exception {
        registarVenda();

        mvc.perform(get("/api/products/" + produtoId))
                .andExpect(jsonPath("$.stockAtual").value(800.0));
    }

    @Test
    @DisplayName("a listagem de vendas traz os itens de cada venda")
    void listagemTrazOsItens() throws Exception {
        registarVenda();

        mvc.perform(get("/api/sales"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.conteudo[0].itens.length()").value(1))
                .andExpect(jsonPath("$.conteudo[0].itens[0].produtoNome").value("Cigarros SM"))
                .andExpect(jsonPath("$.conteudo[0].itens[0].nivelId").value(caixaId));
    }

    @Test
    @DisplayName("ver uma venda pelo id traz os itens")
    void verVendaPeloId() throws Exception {
        String vendaId = registarVenda();

        mvc.perform(get("/api/sales/" + vendaId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itens[0].produtoNome").value("Cigarros SM"));
    }

    @Test
    @DisplayName("cancelar devolve a venda cancelada e repõe o stock")
    void cancelarDevolveAVenda() throws Exception {
        String vendaId = registarVenda();

        mvc.perform(post("/api/sales/" + vendaId + "/cancel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("cancelada"))
                .andExpect(jsonPath("$.itens[0].produtoNome").value("Cigarros SM"));

        mvc.perform(get("/api/products/" + produtoId))
                .andExpect(jsonPath("$.stockAtual").value(1000.0));
    }

    @Test
    @DisplayName("reenviar a mesma venda devolve a que já existe, com os itens")
    void reenvioDevolveAVendaExistente() throws Exception {
        String vendaId = UUID.randomUUID().toString();
        String corpo = """
                {
                  "id": "%s",
                  "itens": [{"produtoId": "%s", "nivelId": "%s", "quantidade": 1}],
                  "desconto": 0, "formaPagamento": "mpesa"
                }
                """.formatted(vendaId, produtoId, caixaId);

        mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/sales").contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[0].produtoNome").value("Cigarros SM"));
    }

    @Test
    @DisplayName("o histórico de movimentos de um produto responde")
    void historicoDeMovimentos() throws Exception {
        registarVenda();

        mvc.perform(get("/api/stock/movements/" + produtoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conteudo[0].produtoId").value(produtoId));
    }
}
