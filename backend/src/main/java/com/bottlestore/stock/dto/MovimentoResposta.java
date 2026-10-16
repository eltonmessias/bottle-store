package com.bottlestore.stock.dto;

import com.bottlestore.stock.MovimentoStock;
import com.bottlestore.stock.TipoMovimento;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * @param qtdBase    o que o movimento moveu, em unidades base e com sinal
 * @param stockAtual stock do produto depois deste movimento
 */
public record MovimentoResposta(
        UUID id,
        UUID produtoId,
        TipoMovimento tipo,
        BigDecimal qtdBase,
        UUID vendaId,
        String nota,
        OffsetDateTime criadoEm,
        BigDecimal stockAtual) {

    public static MovimentoResposta de(MovimentoStock movimento, BigDecimal stockAtual) {
        return new MovimentoResposta(
                movimento.getId(),
                movimento.getProduto().getId(),
                movimento.getTipo(),
                movimento.getQtdBase(),
                movimento.getVendaId(),
                movimento.getNota(),
                movimento.getCriadoEm(),
                stockAtual);
    }
}
