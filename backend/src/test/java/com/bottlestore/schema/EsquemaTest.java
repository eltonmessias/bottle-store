package com.bottlestore.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.bottlestore.TesteIntegracaoBase;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * O esquema como esta depois da V6: as tabelas, a vista do stock e as
 * restricoes que guardam as regras do negocio.
 *
 * <p>Vale a pena ter isto em SQL cru e nao pelas entidades: o que se esta a
 * testar e precisamente que a base diz "nao" quando a aplicacao se enganar, ou
 * quando alguem lhe escrever por fora. Uma regra que so vive no Java nao e uma
 * regra, e um costume.
 *
 * <p>Cada teste corre numa transacao revertida no fim.
 */
@Transactional
@DisplayName("Esquema da base de dados")
class EsquemaTest extends TesteIntegracaoBase {

    /** Uma segunda loja, para provar o que separa as lojas. */
    private static final UUID OUTRA_LOJA =
            UUID.fromString("00000000-0000-0000-0000-0000000000ff");

    @Autowired
    private JdbcTemplate jdbc;

    // ---------------------------------------------------------------- tabelas

    @Test
    @DisplayName("cria todas as tabelas do modelo")
    void criaTodasAsTabelas() {
        String[] tabelas = {
            "tenants", "tenant_counters", "users", "categories", "products", "sale_units",
            "customers", "cash_sessions", "sales", "sale_items", "stock_movements",
            "credit_payments", "stock_balances", "audit_log"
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
    @DisplayName("cria a vista current_stock")
    void criaAVistaDoStock() {
        Boolean existe = jdbc.queryForObject(
                "select exists (select 1 from information_schema.views"
                        + " where table_schema = 'public' and table_name = 'current_stock')",
                Boolean.class);
        assertThat(existe).isTrue();
    }

    @Test
    @DisplayName("products já não tem a coluna stock_inicial: o arranque é um movimento")
    void produtosNaoTemStockInicial() {
        Boolean existe = jdbc.queryForObject(
                "select exists (select 1 from information_schema.columns"
                        + " where table_name = 'products' and column_name = 'stock_inicial')",
                Boolean.class);
        assertThat(existe).isFalse();
    }

    // ----------------------------------------------------------- current_stock

    @Nested
    @DisplayName("vista current_stock")
    class VistaDoStock {

        @Test
        @DisplayName("sem movimentos, o stock é zero")
        void semMovimentosDaZero() {
            UUID produto = criarProduto("Cerveja 2M");

            assertThat(stockDe(produto)).isEqualByComparingTo("0.000");
        }

        @Test
        @DisplayName("a abertura é o primeiro movimento, e conta como os outros")
        void aAberturaConta() {
            UUID produto = criarProduto("Cerveja 2M");

            criarMovimento(produto, "opening", new BigDecimal("50.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("50.000");
        }

        @Test
        @DisplayName("entradas somam e vendas subtraem, em unidades base")
        void somaOLedger() {
            UUID produto = criarProduto("Cigarros SM");

            // Entrada de 1 caixa = 200 unidades base.
            criarMovimento(produto, "purchase", new BigDecimal("200.000"));
            // Venda de 1 maco = 20 unidades base.
            criarMovimento(produto, "sale", new BigDecimal("-20.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("180.000");
        }

        @Test
        @DisplayName("uma devolução repõe exatamente o que a venda retirou")
        void devolucaoRepoeOStock() {
            UUID produto = criarProduto("Vinho Tinto");
            criarMovimento(produto, "opening", new BigDecimal("10.000"));
            criarMovimento(produto, "sale", new BigDecimal("-3.000"));
            assertThat(stockDe(produto)).isEqualByComparingTo("7.000");

            criarMovimento(produto, "return", new BigDecimal("3.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("10.000");
        }

        @Test
        @DisplayName("movimentos de vários dispositivos somam todos (nada se perde)")
        void somaMovimentosDeVariosDispositivos() {
            UUID produto = criarProduto("Refresco");
            criarMovimento(produto, "opening", new BigDecimal("100.000"));

            // Duas vendas criadas offline em dispositivos diferentes.
            criarMovimento(produto, "sale", new BigDecimal("-12.000"));
            criarMovimento(produto, "sale", new BigDecimal("-8.000"));

            assertThat(stockDe(produto)).isEqualByComparingTo("80.000");
        }
    }

    // -------------------------------------------------------- o que separa lojas

    @Nested
    @DisplayName("o que separa as lojas")
    class SeparacaoDeLojas {

        @Test
        @DisplayName("duas lojas podem ter uma categoria com o mesmo nome")
        void categoriaRepeteEntreLojas() {
            criarOutraLoja();
            jdbc.update("insert into categories (tenant_id, name) values (?, 'Cerveja')",
                    LOJA_DE_TESTE);

            jdbc.update("insert into categories (tenant_id, name) values (?, 'Cerveja')",
                    OUTRA_LOJA);

            Integer quantas = jdbc.queryForObject(
                    "select count(*) from categories where lower(name) = 'cerveja'",
                    Integer.class);
            assertThat(quantas).isEqualTo(2);
        }

        @Test
        @DisplayName("dentro da mesma loja, não")
        void categoriaNaoRepeteDentroDaLoja() {
            jdbc.update("insert into categories (tenant_id, name) values (?, 'Cerveja')",
                    LOJA_DE_TESTE);

            assertThatThrownBy(() -> jdbc.update(
                    "insert into categories (tenant_id, name) values (?, 'CERVEJA')",
                    LOJA_DE_TESTE))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("o mesmo nome de produto pode existir nas duas lojas")
        void produtoRepeteEntreLojas() {
            criarOutraLoja();
            criarProduto("Castle Lite");

            jdbc.update("insert into products (id, tenant_id, name) values (?, ?, 'Castle Lite')",
                    UUID.randomUUID(), OUTRA_LOJA);

            Integer quantos = jdbc.queryForObject(
                    "select count(*) from products where name = 'Castle Lite'", Integer.class);
            assertThat(quantos).isEqualTo(2);
        }

        @Test
        @DisplayName("o número 1 existe em cada loja, uma vez só")
        void numeroDaVendaEUnicoPorLoja() {
            criarOutraLoja();
            criarVenda(LOJA_DE_TESTE, 1, "cash", null);
            criarVenda(OUTRA_LOJA, 1, "cash", null);

            assertThatThrownBy(() -> criarVenda(LOJA_DE_TESTE, 1, "cash", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("todas as tabelas têm RLS ligado e uma política por loja")
        void todasAsTabelasTemPolitica() {
            List<String> semPolitica = jdbc.queryForList("""
                    select c.relname
                      from pg_class c
                      join pg_namespace n on n.oid = c.relnamespace
                     where n.nspname = 'public'
                       and c.relkind = 'r'
                       and c.relname <> 'flyway_schema_history'
                       and (c.relrowsecurity = false
                            or not exists (select 1 from pg_policy p
                                            where p.polrelid = c.oid))
                     order by c.relname
                    """, String.class);

            assertThat(semPolitica).isEmpty();
        }
    }

    // ------------------------------------------------------------- restricoes

    @Nested
    @DisplayName("restrições do esquema")
    class Restricoes {

        @Test
        @DisplayName("um nível de venda com fator zero ou negativo é rejeitado")
        void fatorTemDeSerPositivo() {
            UUID produto = criarProduto("Whisky");

            assertThatThrownBy(() -> jdbc.update(
                    "insert into sale_units (tenant_id, product_id, name, factor, sale_price)"
                            + " values (?, ?, 'Caixa', 0, 1200)", LOJA_DE_TESTE, produto))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("uma forma de pagamento desconhecida é rejeitada")
        void formaDePagamentoTemDeSerConhecida() {
            assertThatThrownBy(() -> criarVenda(LOJA_DE_TESTE, 90, "bitcoin", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("as cinco formas de pagamento são aceites")
        void aceitaAsCincoFormas() {
            UUID cliente = criarCliente("Senhor Alberto");
            int numero = 100;
            for (String forma : new String[] {"cash", "mpesa", "emola", "card"}) {
                criarVenda(LOJA_DE_TESTE, numero++, forma, null);
            }
            criarVenda(LOJA_DE_TESTE, numero, "credit", cliente);

            Integer vendas = jdbc.queryForObject(
                    "select count(*) from sales where number >= 100", Integer.class);
            assertThat(vendas).isEqualTo(5);
        }

        @Test
        @DisplayName("fiar sem cliente é rejeitado pela própria base")
        void fiadoExigeCliente() {
            assertThatThrownBy(() -> criarVenda(LOJA_DE_TESTE, 91, "credit", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um fiado não se paga com fiado")
        void recebimentoNaoPodeSerFiado() {
            UUID cliente = criarCliente("Dona Rosa");
            UUID venda = criarVenda(LOJA_DE_TESTE, 92, "credit", cliente);

            assertThatThrownBy(() -> jdbc.update("""
                    insert into credit_payments
                        (id, tenant_id, sale_id, amount, payment_method, received_at)
                    values (?, ?, ?, 50, 'credit', now())
                    """, UUID.randomUUID(), LOJA_DE_TESTE, venda))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um estado de venda desconhecido é rejeitado")
        void estadoDaVendaTemDeSerConhecido() {
            assertThatThrownBy(() -> jdbc.update("""
                    insert into sales
                        (id, tenant_id, number, total, subtotal, payment_method, sold_at, status)
                    values (?, ?, 93, 100, 100, 'cash', now(), 'apagada')
                    """, UUID.randomUUID(), LOJA_DE_TESTE))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um tipo de movimento desconhecido é rejeitado")
        void tipoDeMovimentoTemDeSerConhecido() {
            UUID produto = criarProduto("Gin");

            assertThatThrownBy(() -> criarMovimento(produto, "roubo", new BigDecimal("-1.000")))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um movimento de zero não é um movimento")
        void movimentoDeZeroERejeitado() {
            UUID produto = criarProduto("Vodka");

            assertThatThrownBy(() -> criarMovimento(produto, "purchase", BigDecimal.ZERO))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("um produto só pode ter uma abertura")
        void aberturaSoUma() {
            UUID produto = criarProduto("Conhaque");
            criarMovimento(produto, "opening", new BigDecimal("10.000"));

            assertThatThrownBy(() ->
                    criarMovimento(produto, "opening", new BigDecimal("10.000")))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("uma linha de venda com quantidade zero é rejeitada")
        void quantidadeDaLinhaTemDeSerPositiva() {
            UUID produto = criarProduto("Cerveja Laurentina");
            UUID venda = criarVenda(LOJA_DE_TESTE, 94, "cash", null);

            assertThatThrownBy(() -> jdbc.update("""
                    insert into sale_items
                        (tenant_id, sale_id, product_id, product_name, unit_name, factor,
                         quantity, unit_price, line_total)
                    values (?, ?, ?, 'Cerveja Laurentina', 'Unidade', 1, 0, 100, 0)
                    """, LOJA_DE_TESTE, venda, produto))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }

        @Test
        @DisplayName("apagar um produto arrasta os seus níveis de venda")
        void apagarProdutoArrastaOsNiveis() {
            UUID produto = criarProduto("Tabaco");
            jdbc.update("insert into sale_units (tenant_id, product_id, name, factor, sale_price)"
                    + " values (?, ?, 'Unidade', 1, 50)", LOJA_DE_TESTE, produto);

            jdbc.update("delete from products where id = ?", produto);

            Integer niveis = jdbc.queryForObject(
                    "select count(*) from sale_units where product_id = ?",
                    Integer.class, produto);
            assertThat(niveis).isZero();
        }
    }

    // ---------------------------------------------------------------- auxilio

    private void criarOutraLoja() {
        jdbc.update("insert into tenants (id, name) values (?, 'Loja da esquina')", OUTRA_LOJA);
        jdbc.update("insert into tenant_counters (tenant_id) values (?)", OUTRA_LOJA);
    }

    private UUID criarProduto(String nome) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into products (id, tenant_id, name) values (?, ?, ?)",
                id, LOJA_DE_TESTE, nome);
        return id;
    }

    private UUID criarCliente(String nome) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into customers (id, tenant_id, name) values (?, ?, ?)",
                id, LOJA_DE_TESTE, nome);
        return id;
    }

    private UUID criarVenda(UUID loja, int numero, String formaPagamento, UUID clienteId) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into sales
                    (id, tenant_id, number, total, subtotal, payment_method, sold_at, customer_id)
                values (?, ?, ?, 100, 100, ?, ?, ?)
                """, id, loja, numero, formaPagamento, OffsetDateTime.now(), clienteId);
        return id;
    }

    private void criarMovimento(UUID produtoId, String tipo, BigDecimal qtdBase) {
        jdbc.update("""
                insert into stock_movements
                    (id, tenant_id, product_id, kind, base_quantity, occurred_at)
                values (?, ?, ?, ?, ?, now())
                """, UUID.randomUUID(), LOJA_DE_TESTE, produtoId, tipo, qtdBase);
    }

    private BigDecimal stockDe(UUID produtoId) {
        return jdbc.queryForObject(
                "select quantity from current_stock where product_id = ?",
                BigDecimal.class, produtoId);
    }
}
