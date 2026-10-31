package com.bottlestore.stock;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MovimentoStockRepository extends JpaRepository<MovimentoStock, UUID> {

    /**
     * Stock atual de um produto, lido da vista {@code current_stock}, que e a
     * soma do ledger e mais nada.
     *
     * <p>O {@code tenant_id} vai aqui a mao porque isto e SQL nativo: o
     * {@code @TenantId} do Hibernate nao chega a consultas escritas assim.
     * Sem ele, o stock de um produto de outra loja era visivel a quem lhe
     * acertasse no id.
     */
    @Query(value = """
            select quantity from current_stock
             where product_id = :produtoId and tenant_id = :tenantId
            """, nativeQuery = true)
    java.math.BigDecimal stockDoProduto(@Param("produtoId") UUID produtoId,
            @Param("tenantId") UUID tenantId);

    /** Stock atual de vários produtos numa só consulta (para as listagens). */
    @Query(value = """
            select product_id as produtoId, quantity as stock
              from current_stock
             where product_id in (:produtoIds) and tenant_id = :tenantId
            """, nativeQuery = true)
    List<StockDeProduto> stockDosProdutos(@Param("produtoIds") Collection<UUID> produtoIds,
            @Param("tenantId") UUID tenantId);

    List<MovimentoStock> findByVendaId(UUID vendaId);

    Page<MovimentoStock> findByProdutoIdOrderByOcorridoEmDesc(UUID produtoId, Pageable paginacao);

    /**
     * O movimento de abertura de um produto, se existir.
     *
     * <p>E o que era a coluna {@code products.stock_inicial} ate a V6. Ha no
     * maximo um por produto, garantido por indice unico.
     */
    java.util.Optional<MovimentoStock> findByProdutoIdAndTipo(UUID produtoId, TipoMovimento tipo);

    /** Aberturas de vários produtos numa só consulta (para as listagens). */
    @Query("""
            select m.produto.id as produtoId, m.qtdBase as stock
              from MovimentoStock m
             where m.tipo = com.bottlestore.stock.TipoMovimento.ABERTURA
               and m.produto.id in :produtoIds
            """)
    List<StockDeProduto> aberturasDosProdutos(@Param("produtoIds") Collection<UUID> produtoIds);

    /** Projecao da vista current_stock. */
    interface StockDeProduto {
        UUID getProdutoId();

        java.math.BigDecimal getStock();
    }
}
