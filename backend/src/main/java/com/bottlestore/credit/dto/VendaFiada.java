package com.bottlestore.credit.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Uma venda fiada e o que dela ja se recebeu. */
public record VendaFiada(
        UUID vendaId,
        OffsetDateTime vendidaEm,
        BigDecimal total,
        BigDecimal recebido,
        BigDecimal emDivida,
        List<RecebimentoResposta> recebimentos) {
}
