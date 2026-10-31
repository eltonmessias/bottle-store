package com.bottlestore.sale;

import com.bottlestore.common.Numeros;
import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.common.StockInsuficienteException;
import com.bottlestore.product.NivelProduto;
import com.bottlestore.product.Produto;
import com.bottlestore.customer.Cliente;
import com.bottlestore.customer.ClienteRepository;
import com.bottlestore.product.ProdutoRepository;
import com.bottlestore.sale.dto.ItemPedido;
import com.bottlestore.sale.dto.VendaPedido;
import com.bottlestore.sale.dto.ResumoDeVendas;
import com.bottlestore.sale.dto.VendaResposta;
import com.bottlestore.stock.StockService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registo e cancelamento de vendas.
 *
 * <p>Criar uma venda e uma unica transacao: venda + itens + movimentos de
 * stock. Se qualquer coisa falhar, nada fica gravado.
 *
 * <p>As contas sao todas feitas aqui — o cliente envia o carrinho e recebe o
 * total, o troco e o lucro ja calculados.
 *
 * <p>Os metodos devolvem DTOs, nao entidades: a conversao tem de acontecer com
 * a transacao ainda aberta, senao os itens — que sao carregados tardiamente —
 * ja nao se conseguem ler.
 */
@Service
public class VendaService {

    private static final int CASAS_DE_DINHEIRO = 2;

    private final VendaRepository vendas;
    private final ProdutoRepository produtos;
    private final StockService stock;
    private final ClienteRepository clientes;
    private final com.bottlestore.tenant.TenantRepository lojas;
    private final com.bottlestore.cash.SessaoDeCaixaService caixa;

    public VendaService(VendaRepository vendas, ProdutoRepository produtos, StockService stock,
            ClienteRepository clientes, com.bottlestore.tenant.TenantRepository lojas,
            com.bottlestore.cash.SessaoDeCaixaService caixa) {
        this.vendas = vendas;
        this.produtos = produtos;
        this.stock = stock;
        this.clientes = clientes;
        this.lojas = lojas;
        this.caixa = caixa;
    }

    // ------------------------------------------------------------------ leitura

    /**
     * Os numeros do periodo inteiro: quantas vendas, quanto entrou, a
     * media por venda e quantas foram canceladas.
     */
    @Transactional(readOnly = true)
    public ResumoDeVendas resumo(OffsetDateTime de, OffsetDateTime ate) {
        var ativas = vendas.resumo(de, ate, EstadoVenda.ATIVA);
        var canceladas = vendas.resumo(de, ate, EstadoVenda.CANCELADA);

        long quantas = ativas.getQuantas();
        BigDecimal recebido = ativas.getTotal();
        BigDecimal media = quantas == 0
                ? BigDecimal.ZERO
                : recebido.divide(BigDecimal.valueOf(quantas), 2, RoundingMode.HALF_UP);

        return new ResumoDeVendas(quantas, recebido, media, canceladas.getQuantas());
    }

    @Transactional(readOnly = true)
    public VendaResposta porId(UUID id) {
        return VendaResposta.de(carregar(id));
    }

    /** A venda com os itens, para uso interno. */
    private Venda carregar(UUID id) {
        return vendas.findWithItensById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Venda não encontrada: " + id));
    }

    @Transactional(readOnly = true)
    public Page<VendaResposta> listar(OffsetDateTime de, OffsetDateTime ate, EstadoVenda estado,
            Pageable paginacao) {
        // O map corre dentro desta transacao: e aqui que os itens de cada venda
        // sao carregados (em lote, pelo @BatchSize).
        return vendas.listar(de, ate, estado, paginacao).map(VendaResposta::de);
    }

    // ------------------------------------------------------------------ escrita

    /**
     * Registra uma venda.
     *
     * <p>Idempotente: reenviar o pedido com o mesmo {@code id} devolve a venda
     * que ja existe, sem criar movimentos novos. E o que torna seguro reenviar
     * uma venda feita offline.
     */
    @Transactional
    public VendaResposta criar(VendaPedido pedido, UUID criadoPor) {
        UUID id = pedido.id() == null ? UUID.randomUUID() : pedido.id();

        var jaExistente = vendas.findWithItensById(id);
        if (jaExistente.isPresent()) {
            return VendaResposta.de(jaExistente.get());
        }

        // Bloqueia os produtos por ordem de id: evita que duas vendas
        // simultaneas com os mesmos produtos se bloqueiem uma a outra.
        Map<UUID, Produto> bloqueados = bloquearProdutos(pedido.itens());

        Venda venda = new Venda(id);
        venda.setNumero(proximoNumero());
        // A que caixa pertence. Fica nulo nas vendas que o dono faca fora de
        // uma sessao -- ele vende sempre. Serve para o fecho de caixa saber o
        // que passou por ela.
        venda.setSessaoDeCaixaId(caixa.aberta()
                .map(com.bottlestore.cash.SessaoDeCaixa::getId).orElse(null));
        venda.setFormaPagamento(pedido.formaPagamento());
        venda.setClienteId(clienteDaVenda(pedido));
        venda.setCriadoPor(criadoPor);
        venda.setEstado(EstadoVenda.ATIVA);

        // Soma, por produto, as unidades base que esta venda retira. Tem de ser
        // somado: a mesma venda pode levar duas linhas do mesmo produto.
        Map<UUID, BigDecimal> baseporProduto = new LinkedHashMap<>();

        for (ItemPedido linha : pedido.itens()) {
            Produto produto = bloqueados.get(linha.produtoId());
            if (!produto.isAtivo()) {
                throw new RegraNegocioException("PRODUTO_DESATIVADO",
                        "O produto %s está desativado e não pode ser vendido."
                                .formatted(produto.getNome()));
            }
            NivelProduto nivel = nivelDe(produto, linha.nivelId());

            ItemVenda item = new ItemVenda();
            item.setProduto(produto);
            item.setNivel(nivel);
            // Copias do momento da venda: o historico nao muda se os precos mudarem.
            item.setProdutoNome(produto.getNome());
            item.setNivelNome(nivel.getNome());
            item.setFatorBase(nivel.getFatorBase());
            item.setPrecoVenda(nivel.getPrecoVenda());
            item.setPrecoCompra(nivel.getPrecoCompra());
            item.setQuantidade(linha.quantidade());
            venda.adicionarItem(item);

            baseporProduto.merge(produto.getId(), item.unidadesBase(), BigDecimal::add);
        }

        validarStock(bloqueados, baseporProduto);
        calcularValores(venda, pedido);

        Venda gravada = vendas.saveAndFlush(venda);
        for (ItemVenda item : gravada.getItens()) {
            stock.registarSaidaDeVenda(
                    item.getProduto(), item.unidadesBase(), gravada.getId(), criadoPor);
        }
        return VendaResposta.de(gravada);
    }

    /**
     * Cancela uma venda: muda o estado para {@code cancelada} e cria movimentos
     * de devolucao que repoem exatamente o que a venda retirou. A venda nunca e
     * apagada.
     *
     * <p>Cancelar uma venda ja cancelada nao faz nada — assim um segundo toque
     * ou um reenvio nao repoe o stock duas vezes.
     */
    @Transactional
    public VendaResposta cancelar(UUID id, UUID canceladaPor) {
        Venda venda = carregar(id);
        if (venda.estaCancelada()) {
            return VendaResposta.de(venda);
        }

        venda.setEstado(EstadoVenda.CANCELADA);
        // Quem cancelou e quando: ate aqui so o movimento de devolucao o
        // sabia, e so pela nota. Uma venda cancelada sem autor e uma pergunta
        // que o dono faz e a que ninguem responde.
        venda.setCanceladoPor(canceladaPor);
        venda.setCanceladoEm(java.time.OffsetDateTime.now());
        for (ItemVenda item : venda.getItens()) {
            stock.registarDevolucaoDeVenda(item.getProduto(), item.unidadesBase(),
                    venda.getId(), canceladaPor, "Cancelamento da venda");
        }
        return VendaResposta.de(venda);
    }

    // ------------------------------------------------------------------ auxilio

    /**
     * Consome o proximo numero de venda da loja.
     *
     * <p>Bloqueia a linha do contador e avanca-a na mesma transacao. E o unico
     * sitio que atribui numeros: duas vendas simultaneas serializam-se aqui.
     */
    private long proximoNumero() {
        UUID loja = com.bottlestore.tenant.ContextoDoTenant.exigir();
        Long numero = lojas.proximoNumeroDeVenda(loja);
        if (numero == null) {
            // Loja sem contador: so acontece a uma loja criada por fora das
            // migracoes. Cria-se e tenta-se outra vez, em vez de rebentar.
            lojas.criarContador(loja);
            numero = lojas.proximoNumeroDeVenda(loja);
        }
        lojas.avancarNumeroDeVenda(loja);
        return numero;
    }

    private Map<UUID, Produto> bloquearProdutos(List<ItemPedido> itens) {
        List<UUID> ids = itens.stream()
                .map(ItemPedido::produtoId)
                .distinct()
                .sorted(Comparator.comparing(UUID::toString))
                .toList();

        Map<UUID, Produto> bloqueados = new LinkedHashMap<>();
        for (UUID produtoId : ids) {
            Produto produto = produtos.bloquearPorId(produtoId)
                    .orElseThrow(() -> RecursoNaoEncontradoException.produto(produtoId));
            bloqueados.put(produtoId, produto);
        }
        return bloqueados;
    }

    /**
     * Quem fica a dever.
     *
     * <p>Fiar sem dizer a quem nao e divida de ninguem: e mercadoria que
     * saiu e nunca mais aparece. Nas vendas a pronto o cliente e opcional.
     */
    private UUID clienteDaVenda(VendaPedido pedido) {
        if (!pedido.eFiado()) {
            return pedido.clienteId();
        }
        if (pedido.clienteId() == null) {
            throw new RegraNegocioException("FIADO_SEM_CLIENTE",
                    "Uma venda fiada tem de ficar em nome de um cliente.");
        }
        Cliente cliente = clientes.findById(pedido.clienteId())
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Cliente não encontrado: " + pedido.clienteId()));
        if (!cliente.isAtivo()) {
            throw new RegraNegocioException("CLIENTE_DESATIVADO",
                    "%s está desativado e não pode levar fiado."
                            .formatted(cliente.getNome()));
        }
        return cliente.getId();
    }

    private NivelProduto nivelDe(Produto produto, UUID nivelId) {
        return produto.getNiveis().stream()
                .filter(nivel -> nivel.getId().equals(nivelId))
                .findFirst()
                .orElseThrow(() -> new RegraNegocioException("NIVEL_DE_OUTRO_PRODUTO",
                        "O nível indicado não pertence ao produto %s."
                                .formatted(produto.getNome())));
    }

    /**
     * Recalcula o stock de cada produto da venda e recusa a venda se algum
     * ficasse negativo. A decisao final e sempre do backend.
     */
    private void validarStock(Map<UUID, Produto> produtosDaVenda,
            Map<UUID, BigDecimal> baseporProduto) {
        for (var entrada : baseporProduto.entrySet()) {
            Produto produto = produtosDaVenda.get(entrada.getKey());
            BigDecimal pedido = entrada.getValue();
            BigDecimal disponivel = stock.stockDe(produto.getId());

            if (disponivel.compareTo(pedido) < 0) {
                throw StockInsuficienteException.de(
                        produto.getNome(), disponivel, pedido, produto.getUnidadeBase());
            }
        }
    }

    /**
     * Total, desconto e troco.
     *
     * <p>{@code total = soma das linhas - desconto}. O troco so existe no
     * pagamento em dinheiro, e nesse caso o valor recebido tem de cobrir o
     * total.
     */
    private void calcularValores(Venda venda, VendaPedido pedido) {
        BigDecimal subtotal = venda.subtotal();
        BigDecimal desconto = arredondar(pedido.descontoOuZero());

        if (desconto.compareTo(subtotal) > 0) {
            throw new RegraNegocioException("DESCONTO_INVALIDO",
                    "O desconto (%s MT) não pode ser maior do que o total da venda (%s MT)."
                            .formatted(Numeros.semZerosAtras(desconto),
                                    Numeros.semZerosAtras(subtotal)));
        }

        BigDecimal total = arredondar(subtotal.subtract(desconto));
        venda.setDesconto(desconto);
        venda.setTotal(total);

        if (!pedido.formaPagamento().temTroco()) {
            // Sem troco nas formas electronicas: nao se guarda valor recebido.
            venda.setValorRecebido(null);
            venda.setTroco(arredondar(BigDecimal.ZERO));
            return;
        }

        BigDecimal recebido = pedido.valorRecebido() == null
                ? total
                : arredondar(pedido.valorRecebido());
        if (recebido.compareTo(total) < 0) {
            throw new RegraNegocioException("VALOR_RECEBIDO_INSUFICIENTE",
                    "O valor recebido (%s MT) é menor do que o total a pagar (%s MT)."
                            .formatted(Numeros.semZerosAtras(recebido),
                                    Numeros.semZerosAtras(total)));
        }
        venda.setValorRecebido(recebido);
        venda.setTroco(arredondar(recebido.subtract(total)));
    }

    private static BigDecimal arredondar(BigDecimal valor) {
        return valor.setScale(CASAS_DE_DINHEIRO, RoundingMode.HALF_UP);
    }
}
