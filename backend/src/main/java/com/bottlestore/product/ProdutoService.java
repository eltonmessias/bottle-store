package com.bottlestore.product;

import com.bottlestore.category.Categoria;
import com.bottlestore.category.CategoriaRepository;
import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.product.dto.NivelPedido;
import com.bottlestore.product.dto.ProdutoPedido;
import com.bottlestore.product.dto.ProdutoResposta;
import com.bottlestore.auth.UtilizadorAtual;
import com.bottlestore.stock.StockService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProdutoService {

    private static final int MAXIMO_DE_NIVEIS = 3;

    private final ProdutoRepository produtos;
    private final CategoriaRepository categorias;
    private final StockService stock;
    private final UtilizadorAtual utilizador;

    public ProdutoService(ProdutoRepository produtos, CategoriaRepository categorias,
            StockService stock, UtilizadorAtual utilizador) {
        this.produtos = produtos;
        this.categorias = categorias;
        this.stock = stock;
        this.utilizador = utilizador;
    }

    // ------------------------------------------------------------------ leitura

    /** Listagem do catalogo com o stock atual de cada produto. */
    @Transactional(readOnly = true)
    public Page<ProdutoResposta> listar(boolean apenasAtivos, UUID categoriaId, String procura,
            Pageable paginacao) {
        Page<Produto> pagina = produtos.findAll(
                FiltrosDeProduto.de(apenasAtivos, categoriaId, procura), paginacao);

        List<UUID> ids = pagina.getContent().stream().map(Produto::getId).toList();
        Map<UUID, BigDecimal> stockPorProduto = stock.stockDe(ids);
        // Duas consultas agregadas por pagina, nao duas por produto: o stock
        // de arranque deixou de ser coluna, mas nao vai custar um N+1.
        Map<UUID, BigDecimal> aberturaPorProduto = stock.aberturaDe(ids);

        return pagina.map(produto -> ProdutoResposta.de(
                produto,
                stockPorProduto.getOrDefault(produto.getId(), BigDecimal.ZERO),
                aberturaPorProduto.getOrDefault(produto.getId(), BigDecimal.ZERO)));
    }

    @Transactional(readOnly = true)
    public ProdutoResposta porId(UUID id) {
        Produto produto = carregar(id);
        return ProdutoResposta.de(produto, stock.stockDe(id), stock.aberturaDe(id));
    }

    // ------------------------------------------------------------------ escrita

    @Transactional
    public ProdutoResposta criar(ProdutoPedido pedido) {
        validarNiveis(pedido.niveis());

        Produto produto = new Produto();
        produto.setNome(pedido.nome().trim());
        produto.setUnidadeBase(pedido.unidadeBase().trim());
        produto.setStockMinimo(ouZero(pedido.stockMinimo()));
        produto.setCategoria(categoriaDe(pedido.categoriaId()));
        produto.setAtivo(true);

        pedido.niveis().forEach(nivel -> produto.adicionarNivel(novoNivel(nivel)));

        Produto gravado = produtos.saveAndFlush(produto);

        // O stock de arranque e o primeiro movimento do ledger, nao uma coluna.
        // Tem de estar gravado antes de se ler o stock, porque isso e uma
        // consulta nativa sobre a vista e nao ve o que ainda esta na sessao.
        stock.definirAbertura(gravado, pedido.stockInicial(), utilizador.idOuNulo());
        produtos.flush();

        return ProdutoResposta.de(gravado, stock.stockDe(gravado.getId()),
                stock.aberturaDe(gravado.getId()));
    }

    /**
     * Edita o produto e os seus niveis.
     *
     * <p>Os niveis que vierem com {@code id} sao atualizados, os que vierem sem
     * {@code id} sao criados e os que faltarem no pedido sao removidos. O
     * O stock de arranque so muda se vier preenchido — mexer nele move o
     * stock de todo o historico, por isso nao se altera por omissao.
     */
    @Transactional
    public ProdutoResposta atualizar(UUID id, ProdutoPedido pedido) {
        validarNiveis(pedido.niveis());

        Produto produto = carregar(id);
        produto.setNome(pedido.nome().trim());
        produto.setUnidadeBase(pedido.unidadeBase().trim());
        produto.setStockMinimo(ouZero(pedido.stockMinimo()));
        produto.setCategoria(categoriaDe(pedido.categoriaId()));
        if (pedido.stockInicial() != null) {
            stock.definirAbertura(produto, pedido.stockInicial(), utilizador.idOuNulo());
        }

        aplicarNiveis(produto, pedido.niveis());

        try {
            produtos.flush();
        } catch (DataIntegrityViolationException excecao) {
            // Acontece ao remover um nivel que ja foi usado numa venda:
            // sale_items.sale_unit_id aponta para ele.
            throw new RegraNegocioException("NIVEL_EM_USO",
                    "Não é possível remover um nível de venda que já foi usado em vendas. "
                            + "Altere os preços desse nível em vez de o apagar.");
        }
        return ProdutoResposta.de(produto, stock.stockDe(id), stock.aberturaDe(id));
    }

    /** Desativa o produto. Nunca se apaga: o historico de vendas depende dele. */
    @Transactional
    public void desativar(UUID id) {
        Produto produto = carregar(id);
        produto.setAtivo(false);
    }

    /**
     * Devolve o produto ao balcao.
     *
     * <p>Desativar e uma decisao que se muda: a marca volta a entrar, ou
     * desativou-se o produto errado. O stock nao se mexe — os movimentos
     * continuaram todos la, e a conta e a mesma de antes.
     */
    @Transactional
    public ProdutoResposta reativar(UUID id) {
        Produto produto = carregar(id);
        produto.setAtivo(true);
        return ProdutoResposta.de(produto, stock.stockDe(id), stock.aberturaDe(id));
    }

    // ------------------------------------------------------------------ auxilio

    private Produto carregar(UUID id) {
        return produtos.findWithNiveisById(id)
                .orElseThrow(() -> RecursoNaoEncontradoException.produto(id));
    }

    private Categoria categoriaDe(UUID categoriaId) {
        if (categoriaId == null) {
            return null;
        }
        return categorias.findById(categoriaId)
                .orElseThrow(() -> RecursoNaoEncontradoException.categoria(categoriaId));
    }

    /**
     * Regras dos niveis que a validacao de campo nao apanha: no maximo tres e
     * sem nomes repetidos.
     */
    private void validarNiveis(List<NivelPedido> niveis) {
        if (niveis.size() > MAXIMO_DE_NIVEIS) {
            throw new RegraNegocioException("NIVEIS_INVALIDOS",
                    "Um produto pode ter no máximo %d níveis de venda.".formatted(
                            MAXIMO_DE_NIVEIS));
        }
        Set<String> nomes = new HashSet<>();
        for (NivelPedido nivel : niveis) {
            String nome = nivel.nome().trim().toLowerCase(Locale.ROOT);
            if (!nomes.add(nome)) {
                throw new RegraNegocioException("NIVEIS_INVALIDOS",
                        "Há dois níveis com o nome \"%s\".".formatted(nivel.nome().trim()));
            }
        }
    }

    private NivelProduto novoNivel(NivelPedido pedido) {
        NivelProduto nivel = new NivelProduto();
        copiar(pedido, nivel);
        return nivel;
    }

    private void copiar(NivelPedido pedido, NivelProduto nivel) {
        nivel.setNome(pedido.nome().trim());
        nivel.setFatorBase(pedido.fatorBase());
        nivel.setPrecoCompra(pedido.precoCompra());
        nivel.setPrecoVenda(pedido.precoVenda());
        nivel.setOrdem(pedido.ordemOuZero());
    }

    private void aplicarNiveis(Produto produto, List<NivelPedido> pedidos) {
        Map<UUID, NivelProduto> existentes = produto.getNiveis().stream()
                .collect(java.util.stream.Collectors.toMap(NivelProduto::getId, nivel -> nivel));

        List<NivelProduto> mantidos = new ArrayList<>();
        for (NivelPedido pedido : pedidos) {
            if (pedido.id() == null) {
                NivelProduto novo = novoNivel(pedido);
                novo.setProduto(produto);
                mantidos.add(novo);
                continue;
            }
            NivelProduto existente = existentes.get(pedido.id());
            if (existente == null) {
                throw RecursoNaoEncontradoException.nivel(pedido.id());
            }
            copiar(pedido, existente);
            mantidos.add(existente);
        }

        // orphanRemoval apaga os niveis que ficaram fora da lista.
        produto.getNiveis().clear();
        produto.getNiveis().addAll(mantidos);
    }

    private static BigDecimal ouZero(BigDecimal valor) {
        return valor == null ? BigDecimal.ZERO : valor;
    }
}
