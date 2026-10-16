package com.bottlestore.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.bottlestore.TesteIntegracaoBase;
import java.math.BigDecimal;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Valida a migracao V1: as tabelas, a vista stock_atual e as restricoes que
 * protegem as regras de negocio. Cada teste corre numa transacao revertida no fim.
 */
@Transactional
@DisplayName("Migracao V1 - esquema do MVP")
class EsquemaV1Test extends TesteIntegracaoBase {

    @Autowired
    private JdbcTemplate jdbc;

    // ---------------------------------------------------------------- tabelas

    @Test
    @DisplayName("cria todas as tabelas da Parte 1")
    void criaTodasAsTabelas() {
        String[] tabelas = {
            "profiles", "categories", "products", "product_levels",
            "sales", "sale_items", "stock_movements"
        };
        for (String tabela : tabelas) {
            Boolean existe = jdbc.queryForObject(
                    "select exists (select 1 from information_schema.tables"
                            + " where table_schema = 'public' and table_name = ?)",
                    Boolean.class, tabela);
            assertThat(existe).as("tabela %s", tabela).isTrue();
        }
    }

    @Test
    @DisplayName("cria a vista stock_atual")
    void criaAVistaStockAtual() {
        Boolean existe = jdbc.queryForObject(
                "select exists (select 1 from information_schema.views"
                        + " where table_schema = 'public' and table_name = 'stock_atual')",
                Boolean.class);
        assertThat(existe).isTrue();
    }

    // ------------------------------------------------------------ stock_atual

    @Nested
    @DisplayName("vista stock_atual")
    class VistaStockAtual {

        @Test
        @DisplayName("sem movimentos, o stock e o stock inicial")
        void semMovimentosDaStockInicial() {
            UUID produto = criarProduto("Cerveja 2M", new BigDecimal("50.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("50.000");
        }

        @Test
        @DisplayName("entradas somam e vendas subtraem, em unidades base")
        void somaOLedger() {
            UUID produto = criarProduto("Cigarros SM", BigDecimal.ZERO);

            // Entrada de 1 caixa = 200 unidades base.
            criarMovimento(produto, "entrada", new BigDecimal("200.000"));
            // Venda de 1 maco = 20 unidades base.
            criarMovimento(produto, "venda", new BigDecimal("-20.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("180.000");
        }

        @Test
        @DisplayName("uma devolucao repoe exatamente o que a venda retirou")
        void devolucaoRepoeOStock() {
            UUID produto = criarProduto("Vinho Tinto", new BigDecimal("10.000"));
            criarMovimento(produto, "venda", new BigDecimal("-3.000"));
            assertThat(stockDe(produto)).isEqualByComparingTo("7.000");

            criarMovimento(produto, "devolucao", new BigDecimal("3.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("10.000");
        }

        @Test
        @DisplayName("movimentos de varios dispositivos somam todos (nada se perde)")
        void somaMovimentosDeVariosDispositivos() {
            UUID produto = criarProduto("Refresco", new BigDecimal("100.000"));

            // Duas vendas criadas offline em dispositivos diferentes.
            criarMovimento(produto, "venda", new BigDecimal("-12.000"));
            criarMovimento(produto, "venda", new BigDecimal("-8.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("80.000");
        }
    }

    // ------------------------------------------------------------- restricoes

    @Nested
    @DisplayName("restricoes do esquema")
    class Restricoes {

        @Test
        @DisplayName("um nivel com fator_base zero ou negativo e rejeitado")
        void fatorBaseTemDeSerPositivo() {
            UUID produto = criarProduto("Whisky", BigDecimal.ZERO);

            assertThatThrownBy(() -> jdbc.update(
                    "insert into product_levels (produto_id, nome, fator_base, preco_venda)"
                            + " values (?, 'Caixa', 0, 1200)", produto))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("uma forma de pagamento desconhecida e rejeitada")
        void formaDePagamentoTemDeSerConhecida() {
            assertThatThrownBy(() -> jdbc.update(
                    "insert into sales (id, total, forma_pagamento) values (?, 100, 'bitcoin')",
                    UUID.randomUUID()))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("as formas de pagamento do MVP sao aceites")
        void aceitaAsFormasDePagamentoDoMvp() {
            String[] formas = {"dinheiro", "mpesa", "emola", "cartao"};
            for (String forma : formas) {
                jdbc.update("insert into sales (id, total, forma_pagamento) values (?, 100, ?)",
                        UUID.randomUUID(), forma);
            }

            Integer vendas = jdbc.queryForObject("select count(*) from sales", Integer.class);
            assertThat(vendas).isEqualTo(4);
        }

        @Test
        @DisplayName("um estado de venda desconhecido e rejeitado")
        void estadoDaVendaTemDeSerConhecido() {
            assertThatThrownBy(() -> jdbc.update(
                    "insert into sales (id, total, forma_pagamento, estado)"
                            + " values (?, 100, 'dinheiro', 'apagada')", UUID.randomUUID()))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um tipo de movimento desconhecido e rejeitado")
        void tipoDeMovimentoTemDeSerConhecido() {
            UUID produto = criarProduto("Gin", BigDecimal.ZERO);

            assertThatThrownBy(() -> criarMovimento(produto, "roubo", new BigDecimal("-1.000")))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("uma linha de venda com quantidade zero e rejeitada")
        void quantidadeDaLinhaTemDeSerPositiva() {
            UUID produto = criarProduto("Cerveja Laurentina", BigDecimal.ZERO);
            UUID venda = UUID.randomUUID();
            jdbc.update("insert into sales (id, total, forma_pagamento) values (?, 0, 'dinheiro')",
                    venda);

            assertThatThrownBy(() -> jdbc.update(
                    "insert into sale_items (venda_id, produto_id, nivel_nome, fator_base,"
                            + " quantidade, preco_venda) values (?, ?, 'Unidade', 1, 0, 100)",
                    venda, produto))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("o nome de uma categoria nao se repete")
        void nomeDaCategoriaEUnico() {
            jdbc.update("insert into categories (nome) values ('Cerveja')");

            assertThatThrownBy(() ->
                    jdbc.update("insert into categories (nome) values ('Cerveja')"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("apagar um produto arrasta os seus niveis de venda")
        void apagarProdutoArrastaOsNiveis() {
            UUID produto = criarProduto("Tabaco", BigDecimal.ZERO);
            jdbc.update("insert into product_levels (produto_id, nome, fator_base, preco_venda)"
                    + " values (?, 'Unidade', 1, 50)", produto);

            jdbc.update("delete from products where id = ?", produto);

            Integer niveis = jdbc.queryForObject(
                    "select count(*) from product_levels where produto_id = ?",
                    Integer.class, produto);
            assertThat(niveis).isZero();
        }
    }

    // ---------------------------------------------------------------- auxilio

    private UUID criarProduto(String nome, BigDecimal stockInicial) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into products (id, nome, stock_inicial) values (?, ?, ?)",
                id, nome, stockInicial);
        return id;
    }

    private void criarMovimento(UUID produtoId, String tipo, BigDecimal qtdBase) {
        jdbc.update("insert into stock_movements (id, produto_id, tipo, qtd_base)"
                + " values (?, ?, ?, ?)", UUID.randomUUID(), produtoId, tipo, qtdBase);
    }

    private BigDecimal stockDe(UUID produtoId) {
        return jdbc.queryForObject("select stock from stock_atual where produto_id = ?",
                BigDecimal.class, produtoId);
    }
}
