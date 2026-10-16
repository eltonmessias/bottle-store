package com.bottlestore.sale;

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
     * Vendas num intervalo de datas, opcionalmente filtradas por estado.
     * Os itens sao carregados em lote ({@code @BatchSize}), nao em fetch, para
     * a paginacao continuar a ser feita em SQL.
     */
    @Query("""
            select v from Venda v
            where v.criadoEm >= :de
              and v.criadoEm < :ate
              and (:estado is null or v.estado = :estado)
            order by v.criadoEm desc
            """)
    Page<Venda> listar(
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("estado") EstadoVenda estado,
            Pageable paginacao);
}
