package com.bottlestore.stock;

import com.bottlestore.product.Produto;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Consulta de stock por produto, diretamente sobre a vista
 * {@code current_stock}.
 *
 * <p>Separada do repositorio de produtos porque e uma leitura de relatorio: le
 * a vista e nao carrega entidades.
 *
 * <p>Sendo SQL nativo, o {@code tenant_id} vai a mao em todos os sitios -- o
 * {@code @TenantId} do Hibernate nao alcanca estas consultas.
 */
public interface StockConsultaRepository extends Repository<Produto, UUID> {

    @Query(value = """
            select p.id         as produtoId,
                   p.name       as nome,
                   p.base_unit  as unidadeBase,
                   s.quantity   as stock,
                   p.low_stock  as stockMinimo,
                   p.active     as ativo
            from products p
            join current_stock s on s.product_id = p.id
            where p.tenant_id = :tenantId
              and (:apenasAtivos = false or p.active = true)
              and (:apenasAbaixoDoMinimo = false or s.quantity <= p.low_stock)
              and (cast(:procura as text) is null
                   or lower(p.name) like lower(concat('%', cast(:procura as text), '%')))
            order by p.name
            """,
            countQuery = """
                    select count(*)
                    from products p
                    join current_stock s on s.product_id = p.id
                    where p.tenant_id = :tenantId
                      and (:apenasAtivos = false or p.active = true)
                      and (:apenasAbaixoDoMinimo = false or s.quantity <= p.low_stock)
                      and (cast(:procura as text) is null
                   or lower(p.name) like lower(concat('%', cast(:procura as text), '%')))
                    """,
            nativeQuery = true)
    Page<LinhaDeStock> listar(
            @Param("tenantId") UUID tenantId,
            @Param("apenasAtivos") boolean apenasAtivos,
            @Param("apenasAbaixoDoMinimo") boolean apenasAbaixoDoMinimo,
            @Param("procura") String procura,
            Pageable paginacao);

    /** Uma linha da consulta de stock. */
    interface LinhaDeStock {
        UUID getProdutoId();

        String getNome();

        String getUnidadeBase();

        BigDecimal getStock();

        BigDecimal getStockMinimo();

        boolean getAtivo();
    }
}
