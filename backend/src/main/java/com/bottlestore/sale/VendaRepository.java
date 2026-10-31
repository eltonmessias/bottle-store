package com.bottlestore.sale;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VendaRepository extends JpaRepository<Venda, UUID> {

    @EntityGraph(attributePaths = {"itens", "itens.produto"})
    Optional<Venda> findWithItensById(UUID id);

    /**
     * Vendas num intervalo de datas, pela data do balcao ({@code sold_at}), opcionalmente filtradas por estado.
     * Os itens sao carregados em lote ({@code @BatchSize}), nao em fetch, para
     * a paginacao continuar a ser feita em SQL.
     */
    @Query("""
            select v from Venda v
            where v.vendidoEm >= :de
              and v.vendidoEm < :ate
              and (:estado is null or v.estado = :estado)
            order by v.vendidoEm desc
            """)
    Page<Venda> listar(
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("estado") EstadoVenda estado,
            Pageable paginacao);

    /**
     * Quantas vendas e quanto deram, no periodo inteiro.
     *
     * <p>E uma conta de SQL de proposito: somar no Java obrigava a trazer
     * todas as vendas do periodo so para as contar.
     */
    @Query("""
            select count(v) as quantas, coalesce(sum(v.total), 0) as total
            from Venda v
            where v.vendidoEm >= :de
              and v.vendidoEm < :ate
              and v.estado = :estado
            """)
    ResumoCru resumo(
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("estado") EstadoVenda estado);

    /** Projecao da conta acima. */
    interface ResumoCru {
        long getQuantas();

        BigDecimal getTotal();
    }
}
