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
 * Consulta de stock por produto, diretamente sobre a vista {@code stock_atual}.
 *
 * <p>Separada do repositorio de produtos porque e uma leitura de relatorio: le
 * a vista e nao carrega entidades.
 */
public interface StockConsultaRepository extends Repository<Produto, UUID> {

    @Query(value = """
            select p.id            as produtoId,
                   p.nome          as nome,
                   p.unidade_base  as unidadeBase,
                   s.stock         as stock,
                   p.stock_minimo  as stockMinimo,
                   p.ativo         as ativo
            from products p
            join stock_atual s on s.produto_id = p.id
            where (:apenasAtivos = false or p.ativo = true)
              and (:apenasAbaixoDoMinimo = false or s.stock <= p.stock_minimo)
              and (cast(:procura as text) is null
                   or lower(p.nome) like lower(concat('%', cast(:procura as text), '%')))
            order by p.nome
            """,
            countQuery = """
                    select count(*)
                    from products p
                    join stock_atual s on s.produto_id = p.id
                    where (:apenasAtivos = false or p.ativo = true)
                      and (:apenasAbaixoDoMinimo = false or s.stock <= p.stock_minimo)
                      and (cast(:procura as text) is null
                   or lower(p.nome) like lower(concat('%', cast(:procura as text), '%')))
                    """,
            nativeQuery = true)
    Page<LinhaDeStock> listar(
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
