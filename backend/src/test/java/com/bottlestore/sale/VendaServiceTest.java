package com.bottlestore.sale;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.common.StockInsuficienteException;
import com.bottlestore.product.NivelProduto;
import com.bottlestore.product.Produto;
import com.bottlestore.product.ProdutoRepository;
import com.bottlestore.sale.dto.ItemPedido;
import com.bottlestore.sale.dto.ItemResposta;
import com.bottlestore.sale.dto.VendaPedido;
import com.bottlestore.sale.dto.VendaResposta;
import com.bottlestore.stock.StockService;
import java.math.BigDecimal;
import java.util.List;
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
 * Regras de venda sem base de dados: total, desconto, troco, lucro, recusa de
 * stock insuficiente e idempotencia.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("VendaService")
class VendaServiceTest {

    /** A loja destes testes; a mesma que a migracao V6 deixa criada. */
    private static final UUID LOJA =
            UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID ID_PRODUTO = UUID.randomUUID();
    private static final UUID ID_CAIXA = UUID.randomUUID();
    private static final UUID ID_UNIDADE = UUID.randomUUID();

    @Mock
    private VendaRepository vendas;

    @Mock
    private ProdutoRepository produtos;

    @Mock
    private StockService stock;

    @Mock
    private com.bottlestore.customer.ClienteRepository clientes;

    @Mock
    private com.bottlestore.tenant.TenantRepository lojas;

    @Mock
    private com.bottlestore.cash.SessaoDeCaixaService caixa;

    private VendaService servico;
    private Produto produto;

    @BeforeEach
    void preparar() {
        servico = new VendaService(vendas, produtos, stock, clientes, lojas, caixa);

        // Sem pedido HTTP nao ha quem pouse a loja: estes testes correm o
        // servico a seco, por isso pousam-na eles.
        com.bottlestore.tenant.ContextoDoTenant.definir(LOJA);
        org.mockito.Mockito.lenient()
                .when(lojas.proximoNumeroDeVenda(LOJA)).thenReturn(1L);
        // Sem caixa aberta: e o caso do dono, que vende de qualquer forma.
        org.mockito.Mockito.lenient()
                .when(caixa.aberta()).thenReturn(java.util.Optional.empty());

        produto = new Produto();
        produto.setId(ID_PRODUTO);
        produto.setNome("Cigarros SM");
        produto.setUnidadeBase("unidade");
        produto.setAtivo(true);
        // Caixa: 200 unidades, compra 7000, venda 8000.
        produto.adicionarNivel(nivel(ID_CAIXA, "Caixa", "200", "7000", "8000"));
        // Unidade: compra 35, venda 50.
        produto.adicionarNivel(nivel(ID_UNIDADE, "Unidade", "1", "35", "50"));

        when(produtos.bloquearPorId(ID_PRODUTO)).thenReturn(Optional.of(produto));
        when(vendas.findWithItensById(any())).thenReturn(Optional.empty());
        when(vendas.saveAndFlush(any(Venda.class)))
                .thenAnswer(invocacao -> invocacao.getArgument(0));
        comStockDe("10000");
    }

    private static NivelProduto nivel(UUID id, String nome, String fator, String compra,
            String venda) {
        NivelProduto nivel = new NivelProduto();
        nivel.setId(id);
        nivel.setNome(nome);
        nivel.setFatorBase(new BigDecimal(fator));
        nivel.setPrecoCompra(new BigDecimal(compra));
        nivel.setPrecoVenda(new BigDecimal(venda));
        return nivel;
    }

    private void comStockDe(String stockAtual) {
        when(stock.stockDe(ID_PRODUTO)).thenReturn(new BigDecimal(stockAtual));
    }

    private VendaResposta vender(VendaPedido pedido) {
        return servico.criar(pedido, null);
    }

    /**
     * A entidade que foi gravada. O servico devolve DTOs, mas alguns casos
     * precisam da venda em si (ex.: cancelar o que acabou de ser criado).
     */
    private Venda vendaGravada() {
        ArgumentCaptor<Venda> capturador = ArgumentCaptor.forClass(Venda.class);
        verify(vendas).saveAndFlush(capturador.capture());
        return capturador.getValue();
    }

    private static VendaPedido pedido(List<ItemPedido> itens, String desconto,
            FormaPagamento forma, String recebido) {
        return new VendaPedido(
                UUID.randomUUID(),
                itens,
                desconto == null ? null : new BigDecimal(desconto),
                forma,
                recebido == null ? null : new BigDecimal(recebido),
                null);
    }

    private static ItemPedido item(UUID nivelId, String quantidade) {
        return new ItemPedido(ID_PRODUTO, nivelId, new BigDecimal(quantidade));
    }

    // -------------------------------------------------------------------- total

    @Nested
    @DisplayName("total, desconto e troco")
    class Valores {

        @Test
        @DisplayName("o total é a soma das linhas")
        void totalSomaAsLinhas() {
            // 2 caixas a 8000 + 3 unidades a 50 = 16 150
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "2"), item(ID_UNIDADE, "3")),
                    null, FormaPagamento.MPESA, null));

            assertThat(venda.subtotal()).isEqualByComparingTo("16150.00");
            assertThat(venda.total()).isEqualByComparingTo("16150.00");
        }

        @Test
        @DisplayName("o desconto sai do total")
        void descontoSaiDoTotal() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), "500", FormaPagamento.MPESA, null));

            assertThat(venda.subtotal()).isEqualByComparingTo("8000.00");
            assertThat(venda.desconto()).isEqualByComparingTo("500.00");
            assertThat(venda.total()).isEqualByComparingTo("7500.00");
        }

        @Test
        @DisplayName("um desconto maior do que o total é rejeitado")
        void descontoMaiorQueOTotal() {
            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(ID_UNIDADE, "2")), "500", FormaPagamento.DINHEIRO, "500")))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("não pode ser maior do que o total");
        }

        @Test
        @DisplayName("em dinheiro, o troco é o valor recebido menos o total")
        void trocoEmDinheiro() {
            // 5 unidades a 50 = 250, desconto 20 -> total 230, recebido 500
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_UNIDADE, "5")), "20", FormaPagamento.DINHEIRO, "500"));

            assertThat(venda.total()).isEqualByComparingTo("230.00");
            assertThat(venda.valorRecebido()).isEqualByComparingTo("500.00");
            assertThat(venda.troco()).isEqualByComparingTo("270.00");
        }

        @Test
        @DisplayName("em dinheiro, um valor recebido abaixo do total é rejeitado")
        void valorRecebidoInsuficiente() {
            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(ID_UNIDADE, "5")), null, FormaPagamento.DINHEIRO, "100")))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("menor do que o total a pagar");
        }

        @Test
        @DisplayName("nas formas eletrónicas não há troco nem valor recebido")
        void semTrocoNasFormasEletronicas() {
            for (FormaPagamento forma : List.of(
                    FormaPagamento.MPESA, FormaPagamento.EMOLA, FormaPagamento.CARTAO)) {
                VendaResposta venda = vender(pedido(
                        List.of(item(ID_UNIDADE, "2")), null, forma, "1000"));

                assertThat(venda.formaPagamento()).isEqualTo(forma);
                assertThat(venda.valorRecebido()).isNull();
                assertThat(venda.troco()).isEqualByComparingTo("0.00");
            }
        }
    }

    // -------------------------------------------------------------------- lucro

    @Nested
    @DisplayName("lucro")
    class Lucro {

        @Test
        @DisplayName("é a soma de (venda - compra) x quantidade por linha")
        void lucroPorLinha() {
            // Caixa: (8000-7000) x 2 = 2000; Unidade: (50-35) x 4 = 60
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "2"), item(ID_UNIDADE, "4")),
                    null, FormaPagamento.MPESA, null));

            assertThat(venda.lucro()).isEqualByComparingTo("2060.00");
        }

        @Test
        @DisplayName("o desconto também reduz o lucro")
        void descontoReduzOLucro() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), "300", FormaPagamento.MPESA, null));

            // (8000-7000) - 300 = 700
            assertThat(venda.lucro()).isEqualByComparingTo("700.00");
        }

        @Test
        @DisplayName("uma venda cancelada não tem lucro")
        void vendaCanceladaNaoTemLucro() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));
            assertThat(venda.lucro()).isEqualByComparingTo("1000.00");

            Venda gravada = vendaGravada();
            when(vendas.findWithItensById(venda.id())).thenReturn(Optional.of(gravada));
            VendaResposta cancelada = servico.cancelar(venda.id(), null);

            assertThat(cancelada.lucro()).isEqualByComparingTo("0.00");
        }
    }

    // -------------------------------------------------------------------- stock

    @Nested
    @DisplayName("validação de stock")
    class ValidacaoDeStock {

        @Test
        @DisplayName("vender 1 caixa retira 200 unidades base")
        void vendaDeUmaCaixaRetira200() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));

            ItemResposta linha = venda.itens().get(0);
            assertThat(linha.fatorBase().multiply(linha.quantidade()))
                    .isEqualByComparingTo("200");
            verify(stock).registarSaidaDeVenda(
                    eq(produto), eq(new BigDecimal("200")), eq(venda.id()), eq(null));
        }

        @Test
        @DisplayName("vender acima do stock é rejeitado com mensagem clara")
        void vendaAcimaDoStock() {
            comStockDe("150");

            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null)))
                    .isInstanceOf(StockInsuficienteException.class)
                    .hasMessageContaining("Stock insuficiente para Cigarros SM")
                    .hasMessageContaining("existem 150 unidade")
                    .hasMessageContaining("pedidas 200");

            verify(stock, never()).registarSaidaDeVenda(any(), any(), any(), any());
        }

        @Test
        @DisplayName("duas linhas do mesmo produto somam para a verificação de stock")
        void duasLinhasDoMesmoProdutoSomam() {
            // 1 caixa (200) + 60 unidades = 260 unidades base, mas só há 250.
            comStockDe("250");

            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(ID_CAIXA, "1"), item(ID_UNIDADE, "60")),
                    null, FormaPagamento.MPESA, null)))
                    .isInstanceOf(StockInsuficienteException.class)
                    .hasMessageContaining("pedidas 260");
        }

        @Test
        @DisplayName("vender exatamente todo o stock é aceite")
        void venderTodoOStock() {
            comStockDe("200");

            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));

            assertThat(venda.total()).isEqualByComparingTo("8000.00");
        }

        @Test
        @DisplayName("um produto desativado não pode ser vendido")
        void produtoDesativado() {
            produto.setAtivo(false);

            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(ID_UNIDADE, "1")), null, FormaPagamento.MPESA, null)))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("está desativado");
        }

        @Test
        @DisplayName("um nível de outro produto é rejeitado")
        void nivelDeOutroProduto() {
            assertThatThrownBy(() -> vender(pedido(
                    List.of(item(UUID.randomUUID(), "1")), null, FormaPagamento.MPESA, null)))
                    .isInstanceOf(RegraNegocioException.class)
                    .hasMessageContaining("não pertence ao produto");
        }
    }

    // ------------------------------------------------------------- copia precos

    @Nested
    @DisplayName("cópia dos preços no momento da venda")
    class CopiaDosPrecos {

        @Test
        @DisplayName("a linha guarda nome, fator base e os dois preços do nível")
        void copiaOsDadosDoNivel() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));

            ItemResposta item = venda.itens().get(0);
            assertThat(item.nivelNome()).isEqualTo("Caixa");
            assertThat(item.fatorBase()).isEqualByComparingTo("200");
            assertThat(item.precoVenda()).isEqualByComparingTo("8000");
            assertThat(item.precoCompra()).isEqualByComparingTo("7000");
        }

        @Test
        @DisplayName("mudar o preço do nível depois não muda a venda já feita")
        void mudarPrecoDepoisNaoMudaAVenda() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));

            produto.getNiveis().get(0).setPrecoVenda(new BigDecimal("9999"));

            assertThat(venda.itens().get(0).precoVenda()).isEqualByComparingTo("8000");
            assertThat(venda.subtotal()).isEqualByComparingTo("8000.00");
        }
    }

    // ------------------------------------------------------------- idempotencia

    @Nested
    @DisplayName("idempotência e cancelamento")
    class IdempotenciaECancelamento {

        @Test
        @DisplayName("reenviar a mesma venda devolve a existente sem mexer no stock")
        void reenvioNaoDuplica() {
            UUID id = UUID.randomUUID();
            Venda jaExistente = new Venda(id);
            jaExistente.setFormaPagamento(FormaPagamento.MPESA);
            when(vendas.findWithItensById(id)).thenReturn(Optional.of(jaExistente));

            VendaResposta resultado = servico.criar(new VendaPedido(
                    id, List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null, null), null);

            assertThat(resultado.id()).isEqualTo(id);
            verify(vendas, never()).saveAndFlush(any());
            verify(stock, never()).registarSaidaDeVenda(any(), any(), any(), any());
        }

        @Test
        @DisplayName("cancelar cria uma devolução por linha e muda o estado")
        void cancelarRepoeOStock() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1"), item(ID_UNIDADE, "5")),
                    null, FormaPagamento.MPESA, null));
            Venda gravada = vendaGravada();
            when(vendas.findWithItensById(venda.id())).thenReturn(Optional.of(gravada));

            VendaResposta cancelada = servico.cancelar(venda.id(), null);

            assertThat(cancelada.estado()).isEqualTo(EstadoVenda.CANCELADA);
            verify(stock).registarDevolucaoDeVenda(eq(produto), eq(new BigDecimal("200")),
                    eq(venda.id()), eq(null), any());
            verify(stock).registarDevolucaoDeVenda(eq(produto), eq(new BigDecimal("5")),
                    eq(venda.id()), eq(null), any());
        }

        @Test
        @DisplayName("cancelar uma venda já cancelada não repõe o stock outra vez")
        void cancelarDuasVezesNaoRepoeDuasVezes() {
            VendaResposta venda = vender(pedido(
                    List.of(item(ID_CAIXA, "1")), null, FormaPagamento.MPESA, null));
            Venda gravada = vendaGravada();
            gravada.setEstado(EstadoVenda.CANCELADA);
            when(vendas.findWithItensById(venda.id())).thenReturn(Optional.of(gravada));

            servico.cancelar(venda.id(), null);

            verify(stock, never()).registarDevolucaoDeVenda(any(), any(), any(), any(), any());
        }
    }

    @org.junit.jupiter.api.AfterEach
    void levantarALoja() {
        com.bottlestore.tenant.ContextoDoTenant.limpar();
    }
}
