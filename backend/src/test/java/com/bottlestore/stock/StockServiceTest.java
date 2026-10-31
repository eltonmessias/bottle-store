package com.bottlestore.stock;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.common.StockInsuficienteException;
import com.bottlestore.product.NivelProduto;
import com.bottlestore.product.Produto;
import com.bottlestore.product.ProdutoRepository;
import com.bottlestore.stock.dto.MovimentoPedido;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

/**
 * Regras de stock, sem base de dados: conversao de niveis para unidades base,
 * recusa de stock negativo e idempotencia do reenvio.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("StockService")
class StockServiceTest {

    /** A loja destes testes; a mesma que a migracao V6 deixa criada. */
    private static final UUID LOJA =
            UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID ID_PRODUTO = UUID.randomUUID();
    private static final UUID ID_CAIXA = UUID.randomUUID();
    private static final UUID ID_UNIDADE = UUID.randomUUID();

    @Mock
    private ProdutoRepository produtos;

    @Mock
    private MovimentoStockRepository movimentos;

    @Mock
    private StockConsultaRepository consulta;

    private StockService servico;
    private Produto produto;

    @BeforeEach
    void preparar() {
        servico = new StockService(produtos, movimentos, consulta);

        // Sem pedido HTTP nao ha quem pouse a loja.
        com.bottlestore.tenant.ContextoDoTenant.definir(LOJA);

        produto = new Produto();
        produto.setId(ID_PRODUTO);
        produto.setNome("Cigarros SM");
        produto.setUnidadeBase("unidade");

        produto.adicionarNivel(nivel(ID_CAIXA, "Caixa", "200"));
        produto.adicionarNivel(nivel(ID_UNIDADE, "Unidade", "1"));

        // A resposta do registo inclui o stock depois do movimento, por isso a
        // vista e sempre consultada.
        comStockDe("1000");
    }

    private static NivelProduto nivel(UUID id, String nome, String fatorBase) {
        NivelProduto nivel = new NivelProduto();
        nivel.setId(id);
        nivel.setNome(nome);
        nivel.setFatorBase(new BigDecimal(fatorBase));
        return nivel;
    }

    private MovimentoStock guardado() {
        ArgumentCaptor<MovimentoStock> capturador = ArgumentCaptor.forClass(MovimentoStock.class);
        verify(movimentos).saveAndFlush(capturador.capture());
        return capturador.getValue();
    }

    private void comStockDe(String stock) {
        when(movimentos.stockDoProduto(ID_PRODUTO, LOJA)).thenReturn(new BigDecimal(stock));
    }

    private void comProdutoBloqueavel() {
        when(produtos.bloquearPorId(ID_PRODUTO)).thenReturn(Optional.of(produto));
    }

    // ------------------------------------------------------------- conversoes

    @Nested
    @DisplayName("conversão para unidades base")
    class Conversao {

        @Test
        @DisplayName("uma entrada de 1 caixa soma 200 unidades base")
        void entradaDeUmaCaixa() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();

            servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.ENTRADA, ID_CAIXA,
                    BigDecimal.ONE, "compra na distribuidora"), null);

            MovimentoStock movimento = guardado();
            assertThat(movimento.getQtdBase()).isEqualByComparingTo("200");
            assertThat(movimento.getTipo()).isEqualTo(TipoMovimento.ENTRADA);
            assertThat(movimento.getNota()).isEqualTo("compra na distribuidora");
        }

        @Test
        @DisplayName("sem nível, a quantidade já está em unidades base")
        void semNivelUsaUnidadesBase() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();

            servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.ENTRADA, null,
                    new BigDecimal("35.5"), null), null);

            assertThat(guardado().getQtdBase()).isEqualByComparingTo("35.5");
        }

        @Test
        @DisplayName("um nível de outro produto é rejeitado")
        void nivelDeOutroProduto() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();

            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.ENTRADA, UUID.randomUUID(),
                    BigDecimal.ONE, null), null))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("não pertence ao produto");

            verify(movimentos, never()).saveAndFlush(any());
        }
    }

    // ----------------------------------------------------------- stock negativo

    @Nested
    @DisplayName("o stock nunca fica negativo")
    class StockNegativo {

        @Test
        @DisplayName("um ajuste que deixaria o stock negativo é rejeitado")
        void ajusteAbaixoDeZeroERejeitado() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();
            comStockDe("150");

            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.AJUSTE, ID_CAIXA,
                    new BigDecimal("-1"), "quebra"), null))
                    .isInstanceOf(StockInsuficienteException.class)
                    .hasMessageContaining("Stock insuficiente para Cigarros SM")
                    .hasMessageContaining("existem 150 unidade")
                    .hasMessageContaining("pedidas 200");

            verify(movimentos, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("um ajuste que deixa o stock exatamente a zero é aceite")
        void ajusteAteZeroEAceite() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();
            comStockDe("200");

            servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.AJUSTE, ID_CAIXA,
                    new BigDecimal("-1"), null), null);

            assertThat(guardado().getQtdBase()).isEqualByComparingTo("-200");
        }

        @Test
        @DisplayName("uma entrada é aceite mesmo com o stock a zero (só soma)")
        void entradaNaoVerificaStock() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();
            comStockDe("0");

            servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.ENTRADA, ID_UNIDADE,
                    new BigDecimal("10"), null), null);

            assertThat(guardado().getQtdBase()).isEqualByComparingTo("10");
        }
    }

    // --------------------------------------------------------------- validacoes

    @Nested
    @DisplayName("validações")
    class Validacoes {

        @Test
        @DisplayName("registar uma venda por aqui é rejeitado")
        void vendaNaoSeRegistaPorAqui() {
            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.VENDA, ID_UNIDADE,
                    BigDecimal.ONE, null), null))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("entradas e ajustes");

            verify(movimentos, never()).saveAndFlush(any());
        }

        @Test
        @DisplayName("uma devolução por aqui é rejeitada")
        void devolucaoNaoSeRegistaPorAqui() {
            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.DEVOLUCAO, null,
                    BigDecimal.ONE, null), null))
                    .isInstanceOf(RegraNegocioException.class);
        }

        @Test
        @DisplayName("quantidade zero é rejeitada")
        void quantidadeZeroERejeitada() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();

            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.AJUSTE, null,
                    BigDecimal.ZERO, null), null))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("não pode ser zero");
        }

        @Test
        @DisplayName("uma entrada com quantidade negativa é rejeitada")
        void entradaNegativaERejeitada() {
            when(movimentos.findById(any())).thenReturn(Optional.empty());
            comProdutoBloqueavel();

            assertThatThrownBy(() -> servico.registarEntradaOuAjuste(new MovimentoPedido(
                    UUID.randomUUID(), ID_PRODUTO, TipoMovimento.ENTRADA, null,
                    new BigDecimal("-5"), null), null))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("quantidade positiva");
        }
    }

    // -------------------------------------------------------------- idempotencia

    @Nested
    @DisplayName("idempotência")
    class Idempotencia {

        @Test
        @DisplayName("reenviar o mesmo id devolve o movimento existente sem criar outro")
        void reenvioNaoDuplica() {
            UUID id = UUID.randomUUID();
            MovimentoStock jaExistente = new MovimentoStock(
                    id, produto, TipoMovimento.ENTRADA, new BigDecimal("200"));
            when(movimentos.findById(id)).thenReturn(Optional.of(jaExistente));

            var resultado = servico.registarEntradaOuAjuste(new MovimentoPedido(
                    id, ID_PRODUTO, TipoMovimento.ENTRADA, ID_CAIXA, BigDecimal.ONE, null), null);

            assertThat(resultado.id()).isEqualTo(id);
            assertThat(resultado.qtdBase()).isEqualByComparingTo("200");
            verify(movimentos, never()).saveAndFlush(any());
            verify(produtos, never()).bloquearPorId(any());
        }
    }

    @org.junit.jupiter.api.AfterEach
    void levantarALoja() {
        com.bottlestore.tenant.ContextoDoTenant.limpar();
    }
}
