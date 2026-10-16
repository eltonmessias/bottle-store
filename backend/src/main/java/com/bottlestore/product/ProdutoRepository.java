package com.bottlestore.product;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProdutoRepository extends JpaRepository<Produto, UUID> {

    /**
     * Listagem do catalogo, com filtros opcionais.
     *
     * <p>Sem {@code join fetch}: com {@code Pageable}, uma colecao em fetch
     * obrigaria o Hibernate a paginar em memoria. A categoria e os niveis sao
     * carregados em lote ({@code @BatchSize}), por isso nao ha N+1.
     */
    @Query("""
            select p from Produto p
            where (:apenasAtivos = false or p.ativo = true)
              and (:categoriaId is null or p.categoria.id = :categoriaId)
              and (:procura is null or lower(p.nome) like lower(concat('%', :procura, '%')))
            """)
    Page<Produto> procurar(
            @Param("apenasAtivos") boolean apenasAtivos,
            @Param("categoriaId") UUID categoriaId,
            @Param("procura") String procura,
            Pageable paginacao);

    @EntityGraph(attributePaths = {"categoria", "niveis"})
    Optional<Produto> findWithNiveisById(UUID id);

    /**
     * Carrega o produto bloqueando a linha ate ao fim da transacao.
     *
     * <p>Serializa por produto todas as operacoes que mexem no stock, para que
     * duas vendas simultaneas do mesmo produto nao possam passar as duas pela
     * verificacao e deixar o stock negativo.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Produto p where p.id = :id")
    Optional<Produto> bloquearPorId(@Param("id") UUID id);
}
