package com.bottlestore.stock;

import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.common.StockInsuficienteException;
import com.bottlestore.product.NivelProduto;
import com.bottlestore.product.Produto;
import com.bottlestore.product.ProdutoRepository;
import com.bottlestore.tenant.ContextoDoTenant;
import com.bottlestore.stock.StockConsultaRepository.LinhaDeStock;
import com.bottlestore.stock.dto.MovimentoPedido;
import com.bottlestore.stock.dto.MovimentoResposta;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stock: leitura a partir do ledger e registo de movimentos.
 *
 * <p>Duas regras governam esta classe:
 * <ul>
 *   <li>o stock e sempre calculado -- e a soma do ledger e mais nada, nem
 *       mesmo um stock de arranque somado por fora;</li>
 *   <li>nenhum movimento pode deixar o stock negativo — e verificado depois de
 *       bloquear a linha do produto, para duas operacoes simultaneas nao
 *       passarem as duas.</li>
 * </ul>
 */
@Service
public class StockService {

    private final ProdutoRepository produtos;
    private final MovimentoStockRepository movimentos;
    private final StockConsultaRepository consulta;

    public StockService(ProdutoRepository produtos, MovimentoStockRepository movimentos,
            StockConsultaRepository consulta) {
        this.produtos = produtos;
        this.movimentos = movimentos;
        this.consulta = consulta;
    }

    // ------------------------------------------------------------------ leitura

    /** Stock atual de um produto, em unidades base. */
    @Transactional(readOnly = true)
    public BigDecimal stockDe(UUID produtoId) {
        BigDecimal stock = movimentos.stockDoProduto(produtoId, ContextoDoTenant.exigir());
        if (stock == null) {
            throw RecursoNaoEncontradoException.produto(produtoId);
        }
        return stock;
    }

    /** Stock atual de varios produtos numa so consulta. */
    @Transactional(readOnly = true)
    public Map<UUID, BigDecimal> stockDe(Collection<UUID> produtoIds) {
        if (produtoIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, BigDecimal> porProduto = new HashMap<>();
        movimentos.stockDosProdutos(produtoIds, ContextoDoTenant.exigir()).forEach(linha ->
                porProduto.put(linha.getProdutoId(), linha.getStock()));
        return porProduto;
    }

    @Transactional(readOnly = true)
    public Page<LinhaDeStock> listar(boolean apenasAtivos, boolean apenasAbaixoDoMinimo,
            String procura, Pageable paginacao) {
        return consulta.listar(ContextoDoTenant.exigir(), apenasAtivos, apenasAbaixoDoMinimo,
                textoOuNulo(procura), paginacao);
    }

    /**
     * Historico de movimentos de um produto.
     *
     * <p>A conversao para DTO acontece aqui, com a transacao aberta: o produto
     * de cada movimento e carregado tardiamente e, no controlador, ja nao se
     * conseguiria ler.
     */
    @Transactional(readOnly = true)
    public Page<MovimentoResposta> movimentosDoProduto(UUID produtoId, Pageable paginacao) {
        if (!produtos.existsById(produtoId)) {
            throw RecursoNaoEncontradoException.produto(produtoId);
        }
        return movimentos.findByProdutoIdOrderByOcorridoEmDesc(produtoId, paginacao)
                .map(movimento -> MovimentoResposta.de(movimento, null));
    }

    /**
     * Stock de arranque de um produto: a quantidade do movimento de abertura.
     *
     * <p>Era a coluna {@code products.stock_inicial}. Continua a ser mostrada
     * na ficha do produto, mas agora vem do ledger como tudo o resto.
     */
    @Transactional(readOnly = true)
    public BigDecimal aberturaDe(UUID produtoId) {
        return movimentos.findByProdutoIdAndTipo(produtoId, TipoMovimento.ABERTURA)
                .map(MovimentoStock::getQtdBase)
                .orElse(BigDecimal.ZERO);
    }

    /** Stock de arranque de varios produtos numa so consulta. */
    @Transactional(readOnly = true)
    public Map<UUID, BigDecimal> aberturaDe(Collection<UUID> produtoIds) {
        if (produtoIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, BigDecimal> porProduto = new HashMap<>();
        movimentos.aberturasDosProdutos(produtoIds).forEach(linha ->
                porProduto.put(linha.getProdutoId(), linha.getStock()));
        return porProduto;
    }

    // ------------------------------------------------------------------ escrita

    /**
     * Poe, ou corrige, o stock de arranque de um produto.
     *
     * <p>Ha no maximo um movimento de abertura por produto -- um indice unico
     * garante-o. Corrigi-lo altera a quantidade desse movimento em vez de
     * acrescentar outro: duas aberturas seriam o stock inicial a dobrar.
     *
     * <p>Zero nao e um movimento: a abertura a zero nao cria linha nenhuma, e
     * corrigir para zero apaga a que havia. E o unico sitio do ledger onde uma
     * linha se apaga, e so porque ela representa um estado anterior ao ledger,
     * nao um acontecimento.
     */
    @Transactional
    public void definirAbertura(Produto produto, BigDecimal quantidade, UUID criadoPor) {
        var existente = movimentos.findByProdutoIdAndTipo(produto.getId(),
                TipoMovimento.ABERTURA);

        if (quantidade == null || quantidade.signum() == 0) {
            existente.ifPresent(movimentos::delete);
            return;
        }

        if (existente.isPresent()) {
            existente.get().setQtdBase(quantidade);
            return;
        }

        MovimentoStock abertura = new MovimentoStock(
                UUID.randomUUID(), produto, TipoMovimento.ABERTURA, quantidade);
        abertura.setNota("Stock de arranque.");
        abertura.setCriadoPor(criadoPor);
        movimentos.save(abertura);
    }

    /**
     * Registra uma entrada de mercadoria ou um ajuste.
     *
     * <p>Idempotente: reenviar o pedido com o mesmo {@code id} devolve o
     * movimento que ja existe, sem criar outro. E o que torna seguro o reenvio
     * de operacoes feitas offline.
     */
    @Transactional
    public MovimentoResposta registarEntradaOuAjuste(MovimentoPedido pedido, UUID criadoPor) {
        if (pedido.tipo() != TipoMovimento.ENTRADA && pedido.tipo() != TipoMovimento.AJUSTE) {
            throw new RegraNegocioException("TIPO_NAO_PERMITIDO",
                    "Por aqui só se registam entradas e ajustes. "
                            + "As vendas e devoluções são criadas pelo registo de vendas.");
        }

        UUID id = pedido.id() == null ? UUID.randomUUID() : pedido.id();
        var existente = movimentos.findById(id);
        if (existente.isPresent()) {
            MovimentoStock jaGravado = existente.get();
            return MovimentoResposta.de(jaGravado, stockDe(jaGravado.getProduto().getId()));
        }

        // Bloqueia o produto: a verificacao de stock e a insercao do movimento
        // ficam serializadas por produto.
        Produto produto = produtos.bloquearPorId(pedido.produtoId())
                .orElseThrow(() -> RecursoNaoEncontradoException.produto(pedido.produtoId()));

        BigDecimal qtdBase = paraUnidadesBase(produto, pedido);
        validarSinal(pedido.tipo(), qtdBase);

        if (qtdBase.signum() < 0) {
            BigDecimal disponivel = stockDe(produto.getId());
            if (disponivel.add(qtdBase).signum() < 0) {
                throw StockInsuficienteException.de(produto.getNome(), disponivel,
                        qtdBase.negate(), produto.getUnidadeBase());
            }
        }

        MovimentoStock movimento = new MovimentoStock(id, produto, pedido.tipo(), qtdBase);
        movimento.setNota(textoOuNulo(pedido.nota()));
        movimento.setCriadoPor(criadoPor);
        movimentos.saveAndFlush(movimento);

        // O stock ja conta este movimento: foi gravado acima.
        return MovimentoResposta.de(movimento, stockDe(produto.getId()));
    }

    /**
     * Movimento de saida de uma linha de venda: subtrai {@code unidadesBase} do
     * stock.
     *
     * <p>Nao verifica o stock aqui de proposito. Uma venda pode ter varias
     * linhas do mesmo produto, por isso a verificacao e feita pelo registo de
     * vendas, somando tudo o que a venda retira a cada produto, com a linha do
     * produto ja bloqueada.
     */
    @Transactional
    public MovimentoStock registarSaidaDeVenda(Produto produto, BigDecimal unidadesBase,
            UUID vendaId, UUID criadoPor) {
        return gravarMovimentoDeVenda(
                produto, TipoMovimento.VENDA, unidadesBase.negate(), vendaId, criadoPor, null);
    }

    /** Movimento de devolucao de uma venda cancelada: repoe o stock. */
    @Transactional
    public MovimentoStock registarDevolucaoDeVenda(Produto produto, BigDecimal unidadesBase,
            UUID vendaId, UUID criadoPor, String nota) {
        return gravarMovimentoDeVenda(
                produto, TipoMovimento.DEVOLUCAO, unidadesBase, vendaId, criadoPor, nota);
    }

    private MovimentoStock gravarMovimentoDeVenda(Produto produto, TipoMovimento tipo,
            BigDecimal qtdBase, UUID vendaId, UUID criadoPor, String nota) {
        MovimentoStock movimento = new MovimentoStock(UUID.randomUUID(), produto, tipo, qtdBase);
        movimento.setVendaId(vendaId);
        movimento.setCriadoPor(criadoPor);
        movimento.setNota(textoOuNulo(nota));
        return movimentos.save(movimento);
    }

    // ------------------------------------------------------------------ auxilio

    /**
     * Converte a quantidade do pedido para unidades base: num nivel de venda,
     * {@code quantidade x fator_base}; sem nivel, a quantidade ja esta na
     * unidade base.
     */
    private BigDecimal paraUnidadesBase(Produto produto, MovimentoPedido pedido) {
        if (pedido.nivelId() == null) {
            return pedido.quantidade();
        }
        NivelProduto nivel = produto.getNiveis().stream()
                .filter(candidato -> candidato.getId().equals(pedido.nivelId()))
                .findFirst()
                .orElseThrow(() -> new RegraNegocioException("NIVEL_DE_OUTRO_PRODUTO",
                        "O nível indicado não pertence ao produto %s."
                                .formatted(produto.getNome())));
        return nivel.paraUnidadesBase(pedido.quantidade());
    }

    private void validarSinal(TipoMovimento tipo, BigDecimal qtdBase) {
        if (qtdBase.signum() == 0) {
            throw new RegraNegocioException("QUANTIDADE_INVALIDA",
                    "A quantidade do movimento não pode ser zero.");
        }
        if (tipo == TipoMovimento.ENTRADA && qtdBase.signum() < 0) {
            throw new RegraNegocioException("QUANTIDADE_INVALIDA",
                    "Uma entrada de mercadoria tem de ter quantidade positiva. "
                            + "Para retirar stock, use um ajuste.");
        }
    }

    private static String textoOuNulo(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        return valor.trim();
    }
}
