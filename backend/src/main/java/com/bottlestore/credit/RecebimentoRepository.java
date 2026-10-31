package com.bottlestore.credit;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RecebimentoRepository extends JpaRepository<Recebimento, UUID> {

    List<Recebimento> findByVendaIdOrderByRecebidoEmDesc(UUID vendaId);

    @Query("select coalesce(sum(r.valor), 0) from Recebimento r where r.vendaId = :vendaId")
    BigDecimal recebidoDa(@Param("vendaId") UUID vendaId);

    /**
     * O que entrou de fiado num intervalo, com a venda a que pertence.
     *
     * <p>E daqui que sai a receita do dia: a venda fiada so conta quando o
     * cliente paga, e paga no dia em que pagou.
     */
    @Query("""
            select r from Recebimento r
            where r.recebidoEm >= :de and r.recebidoEm < :ate
            order by r.recebidoEm asc
            """)
    List<Recebimento> noIntervalo(
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate);
}
