package com.bottlestore.customer;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ClienteRepository extends JpaRepository<Cliente, UUID> {

    Optional<Cliente> findByNomeIgnoreCase(String nome);

    /**
     * Clientes por nome ou telefone.
     *
     * <p>O {@code cast} do parametro e preciso: sem ele, um valor nulo chega ao
     * Postgres sem tipo e a consulta rebenta com {@code lower(bytea)}.
     */
    @Query("""
            select c from Cliente c
            where (:ativos is null or c.ativo = :ativos)
              and (
                cast(:procura as string) is null
                or lower(c.nome) like lower(concat('%', cast(:procura as string), '%'))
                or lower(coalesce(c.telefone, '')) like lower(concat('%', cast(:procura as string), '%'))
              )
            order by c.nome asc
            """)
    Page<Cliente> procurar(
            @Param("procura") String procura,
            @Param("ativos") Boolean ativos,
            Pageable paginacao);
}
