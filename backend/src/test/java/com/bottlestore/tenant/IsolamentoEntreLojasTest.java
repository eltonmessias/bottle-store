package com.bottlestore.tenant;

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
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Duas lojas na mesma base de dados, e nenhuma ve a outra.
 *
 * <p>E o teste que justifica tudo o que a V6 fez. Sem ele, o isolamento por
 * loja fica a fe: o {@code @TenantId} do Hibernate parece funcionar, as
 * consultas nativas levam o {@code tenant_id} a mao, e nada disso se ve a
 * olho. O que se ve e isto -- a Maria cria um produto, o Alberto pede a lista
 * e nao o encontra.
 *
 * <p>NAO corre dentro de uma transacao de teste, de proposito. O Hibernate le
 * a loja uma vez, quando abre a sessao: com uma transacao aberta a volta do
 * teste inteiro, as duas donas partilhavam a sessao e o teste provava o
 * contrario do que diz. Como nao ha rollback, a base e limpa a mao.
 *
 * <p>As duas pessoas sao criadas em SQL, nao pela API, porque o registo
 * automatico so serve a primeira e aqui sao precisas duas desde o inicio.
 */
@AutoConfigureMockMvc
@DisplayName("Isolamento entre lojas")
class IsolamentoEntreLojasTest extends TesteIntegracaoBase {

    /** A loja da Maria e a que a migracao deixa criada. */
    private static final UUID LOJA_DA_MARIA = LOJA_DE_TESTE;
    private static final UUID LOJA_DO_ALBERTO =
            UUID.fromString("00000000-0000-0000-0000-0000000000a1");

    private static final UUID MARIA = UUID.fromString("00000000-0000-4000-8000-0000000000a1");
    private static final UUID ALBERTO = UUID.fromString("00000000-0000-4000-8000-0000000000a2");

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void duasLojasComUmaDonaCadaUma() {
        limpar();
        jdbc.update("insert into tenants (id, name) values (?, 'Loja do Alberto')",
                LOJA_DO_ALBERTO);
        jdbc.update("insert into tenant_counters (tenant_id) values (?)", LOJA_DO_ALBERTO);

        criarDona(MARIA, LOJA_DA_MARIA, "Dona Maria");
        criarDona(ALBERTO, LOJA_DO_ALBERTO, "Alberto");
    }

    @AfterEach
    void arrumar() {
        limpar();
    }

    // ---------------------------------------------------------------- catalogo

    @Test
    @DisplayName("o produto de uma loja não aparece na lista da outra")
    void oProdutoDeUmaNaoApareceNaOutra() throws Exception {
        criarProduto(MARIA, "Castle Lite");

        // A mesma marca, na outra loja: e um produto diferente, nao um conflito.
        criarProduto(ALBERTO, "Castle Lite");

        assertThat(nomesDosProdutosDe(MARIA)).containsExactly("Castle Lite");
        assertThat(nomesDosProdutosDe(ALBERTO)).containsExactly("Castle Lite");

        Integer naBase = jdbc.queryForObject(
                "select count(*) from products where name = 'Castle Lite'", Integer.class);
        assertThat(naBase).as("os dois produtos existem, cada um na sua loja").isEqualTo(2);
    }

    @Test
    @DisplayName("pedir o produto da outra loja pelo id dá 404, não 200")
    void naoSeAlcancaOProdutoDaOutraLojaPeloId() throws Exception {
        String produtoDaMaria = criarProduto(MARIA, "Manica");

        mvc.perform(como(get("/api/products/" + produtoDaMaria), ALBERTO))
                .andExpect(status().isNotFound());

        // E a propria Maria continua a alcanca-lo: o 404 e por ser de outra
        // loja, nao por o produto ter deixado de existir.
        mvc.perform(como(get("/api/products/" + produtoDaMaria), MARIA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Manica"));
    }

    @Test
    @DisplayName("o stock de uma loja não entra na consulta da outra")
    void oStockNaoSeMistura() throws Exception {
        criarProduto(MARIA, "Laurentina", 500);
        criarProduto(ALBERTO, "Txilar", 20);

        JsonNode stockDaMaria = corpo(mvc.perform(como(get("/api/stock"), MARIA))
                .andExpect(status().isOk()));
        JsonNode stockDoAlberto = corpo(mvc.perform(como(get("/api/stock"), ALBERTO))
                .andExpect(status().isOk()));

        assertThat(stockDaMaria.get("conteudo")).hasSize(1);
        assertThat(stockDaMaria.get("conteudo").get(0).get("nome").asText())
                .isEqualTo("Laurentina");
        assertThat(stockDoAlberto.get("conteudo")).hasSize(1);
        assertThat(stockDoAlberto.get("conteudo").get(0).get("nome").asText())
                .isEqualTo("Txilar");
    }

    // --------------------------------------------------------------- dinheiro

    @Test
    @DisplayName("a venda de uma loja não entra no relatório da outra")
    void oRelatorioNaoSoma() throws Exception {
        String produtoDaMaria = criarProduto(MARIA, "Castle", 100);
        venderUma(MARIA, produtoDaMaria);

        // O relatorio e feito em SQL escrito a mao, onde o tenant_id vai a
        // mao: e aqui que um filtro em falta somava o dinheiro das duas lojas
        // sem dar erro nenhum.
        JsonNode daMaria = corpo(mvc.perform(como(get("/api/reports/daily"), MARIA))
                .andExpect(status().isOk()));
        JsonNode doAlberto = corpo(mvc.perform(como(get("/api/reports/daily"), ALBERTO))
                .andExpect(status().isOk()));

        assertThat(daMaria.get("totais").get("receita").asDouble()).isGreaterThan(0);
        assertThat(doAlberto.get("totais").get("receita").asDouble())
                .as("o Alberto não vendeu nada hoje")
                .isZero();
        assertThat(doAlberto.get("totais").get("vendas").asInt()).isZero();
    }

    @Test
    @DisplayName("cada loja numera as suas vendas a partir de 1")
    void cadaLojaTemASuaNumeracao() throws Exception {
        venderUma(MARIA, criarProduto(MARIA, "Castle", 100));
        venderUma(ALBERTO, criarProduto(ALBERTO, "Castle", 100));

        Long daMaria = jdbc.queryForObject(
                "select number from sales where tenant_id = ?", Long.class, LOJA_DA_MARIA);
        Long doAlberto = jdbc.queryForObject(
                "select number from sales where tenant_id = ?", Long.class, LOJA_DO_ALBERTO);

        assertThat(daMaria).isEqualTo(1L);
        assertThat(doAlberto).isEqualTo(1L);
    }

    // --------------------------------------------------------------- pessoas

    @Test
    @DisplayName("a lista de utilizadores mostra só quem é da loja")
    void aListaDePessoasNaoSeMistura() throws Exception {
        JsonNode daMaria = corpo(mvc.perform(como(get("/api/profiles"), MARIA))
                .andExpect(status().isOk()));

        assertThat(daMaria.get("conteudo")).hasSize(1);
        assertThat(daMaria.get("conteudo").get(0).get("nome").asText()).isEqualTo("Dona Maria");
    }

    @Test
    @DisplayName("a Maria não retira o acesso ao Alberto, nem lhe muda o papel")
    void naoSeMexeNaPessoaDaOutraLoja() throws Exception {
        // As duas operacoes que mexem mesmo em alguem. Sem o tenant_id na
        // consulta, bastava a Maria saber o id do Alberto para o deixar fora
        // da propria loja dele.
        mvc.perform(como(delete("/api/profiles/" + ALBERTO), MARIA))
                .andExpect(status().isNotFound());

        mvc.perform(como(put("/api/profiles/" + ALBERTO + "/papel"), MARIA)
                        .param("papel", "caixa"))
                .andExpect(status().isNotFound());

        String papel = jdbc.queryForObject(
                "select role from users where id = ?", String.class, ALBERTO);
        Boolean entra = jdbc.queryForObject(
                "select active from users where id = ?", Boolean.class, ALBERTO);
        assertThat(papel).isEqualTo("owner");
        assertThat(entra).isTrue();
    }

    // ---------------------------------------------------------------- auxilio

    private void limpar() {
        jdbc.execute("""
                truncate table sale_items, sales, stock_movements, sale_units, credit_payments,
                               customers, products, categories, users restart identity cascade
                """);
        jdbc.update("delete from tenants where id <> ?", LOJA_DE_TESTE);
        // O contador nao esta nas tabelas truncadas -- e de proposito, numeros
        // de venda nao se reciclam -- por isso reponho-o a mao. Sem isto o
        // numero vinha de onde o teste anterior o deixou.
        jdbc.update("update tenant_counters set next_sale_number = 1");
    }

    private void criarDona(UUID id, UUID loja, String nome) {
        jdbc.update("""
                insert into users (id, tenant_id, auth_id, name, role)
                values (?, ?, ?, ?, 'owner')
                """, id, loja, id, nome);
    }

    private static MockHttpServletRequestBuilder como(MockHttpServletRequestBuilder pedido,
            UUID quem) {
        return pedido.header(HttpHeaders.AUTHORIZATION,
                "Bearer " + ChaveJwtDeTeste.token(quem));
    }

    private String criarProduto(UUID quem, String nome) throws Exception {
        return criarProduto(quem, nome, 0);
    }

    /** Cria um produto e devolve o seu id. */
    private String criarProduto(UUID quem, String nome, int stockInicial) throws Exception {
        MvcResult resultado = mvc.perform(como(post("/api/products"), quem)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nome": "%s", "unidadeBase": "unidade",
                                 "stockInicial": %d, "stockMinimo": 0,
                                 "niveis": [{"nome": "Unidade", "fatorBase": 1,
                                             "precoCompra": 60, "precoVenda": 90}]}
                                """.formatted(nome, stockInicial)))
                .andExpect(status().isCreated())
                .andReturn();
        return json.readTree(resultado.getResponse().getContentAsString()).get("id").asText();
    }

    private void venderUma(UUID quem, String produtoId) throws Exception {
        String nivelId = json.readTree(mvc.perform(como(get("/api/products/" + produtoId), quem))
                        .andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString())
                .get("niveis").get(0).get("id").asText();

        mvc.perform(como(post("/api/sales"), quem)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"id": "%s", "formaPagamento": "dinheiro",
                                 "itens": [{"produtoId": "%s", "nivelId": "%s",
                                            "quantidade": 2}]}
                                """.formatted(UUID.randomUUID(), produtoId, nivelId)))
                .andExpect(status().isCreated());
    }

    private java.util.List<String> nomesDosProdutosDe(UUID quem) throws Exception {
        JsonNode corpo = corpo(mvc.perform(como(get("/api/products"), quem))
                .andExpect(status().isOk()));
        java.util.List<String> nomes = new java.util.ArrayList<>();
        corpo.get("conteudo").forEach(produto -> nomes.add(produto.get("nome").asText()));
        return nomes;
    }

    private JsonNode corpo(org.springframework.test.web.servlet.ResultActions resultado)
            throws Exception {
        return json.readTree(resultado.andReturn().getResponse().getContentAsString());
    }
}
