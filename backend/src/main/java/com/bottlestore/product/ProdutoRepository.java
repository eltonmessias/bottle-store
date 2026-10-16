package com.bottlestore.product;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProdutoRepository
        extends JpaRepository<Produto, UUID>, JpaSpecificationExecutor<Produto> {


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
