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
     * Stock atual de um produto, lido da vista {@code stock_atual}:
     * {@code stock_inicial + soma(qtd_base)}. E esta a fonte de verdade.
     */
    @Query(value = "select stock from stock_atual where produto_id = :produtoId",
            nativeQuery = true)
    java.math.BigDecimal stockDoProduto(@Param("produtoId") UUID produtoId);

    /** Stock atual de vários produtos numa só consulta (para as listagens). */
    @Query(value = "select produto_id as produtoId, stock as stock from stock_atual"
            + " where produto_id in (:produtoIds)", nativeQuery = true)
    List<StockDeProduto> stockDosProdutos(@Param("produtoIds") Collection<UUID> produtoIds);

    List<MovimentoStock> findByVendaId(UUID vendaId);

    Page<MovimentoStock> findByProdutoIdOrderByCriadoEmDesc(UUID produtoId, Pageable paginacao);

    /** Projecao da vista stock_atual. */
    interface StockDeProduto {
        UUID getProdutoId();

        java.math.BigDecimal getStock();
    }
}
