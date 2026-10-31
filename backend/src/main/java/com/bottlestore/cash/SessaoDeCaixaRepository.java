package com.bottlestore.cash;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SessaoDeCaixaRepository extends JpaRepository<SessaoDeCaixa, UUID> {

    /**
     * A sessao da loja que ainda nao foi fechada a mao, se houver.
     *
     * <p>Pode estar expirada -- e esse e o ponto. Uma sessao expirada continua
     * a ser a sessao da loja para o dono lhe poder esticar a janela; quem
     * liberta o lugar e o fecho a mao. Um indice unico garante que ha no
     * maximo uma.
     *
     * <p>A loja nao aparece aqui porque nao precisa: o {@code @TenantId} mete
     * {@code tenant_id = ?} nesta consulta sozinho.
     */
    Optional<SessaoDeCaixa> findByFechadaEmIsNull();

    /** O historico, da mais recente para a mais antiga. */
    Page<SessaoDeCaixa> findAllByOrderByAbertaEmDesc(Pageable paginacao);
}
