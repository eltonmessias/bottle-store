package com.bottlestore.credit.dto;

import com.bottlestore.credit.Recebimento;
import com.bottlestore.sale.FormaPagamento;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record RecebimentoResposta(
        UUID id,
        UUID vendaId,
        BigDecimal valor,
        FormaPagamento formaPagamento,
        String formaPagamentoNome,
        String nota,
        UUID criadoPor,
        OffsetDateTime criadoEm) {

    public static RecebimentoResposta de(Recebimento recebimento) {
        return new RecebimentoResposta(
                recebimento.getId(),
                recebimento.getVendaId(),
                recebimento.getValor(),
                recebimento.getFormaPagamento(),
                recebimento.getFormaPagamento().getEtiqueta(),
                recebimento.getNota(),
                recebimento.getCriadoPor(),
                recebimento.getCriadoEm());
    }
}
