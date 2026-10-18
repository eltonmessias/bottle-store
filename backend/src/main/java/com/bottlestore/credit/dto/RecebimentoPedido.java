package com.bottlestore.credit.dto;

import com.bottlestore.sale.FormaPagamento;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Dinheiro recebido de uma venda fiada.
 *
 * @param id             uuid gerado no dispositivo; reenviar o mesmo nao cobra
 *                       duas vezes
 * @param formaPagamento como o cliente pagou agora (nunca {@code fiado})
 */
public record RecebimentoPedido(
        UUID id,

        @NotNull(message = "A venda é obrigatória.")
        UUID vendaId,

        @NotNull(message = "O valor é obrigatório.")
        @Positive(message = "O valor tem de ser maior do que zero.")
        @Digits(integer = 10, fraction = 2, message = "O valor admite no máximo 2 casas decimais.")
        BigDecimal valor,

        @NotNull(message = "A forma de pagamento é obrigatória.")
        FormaPagamento formaPagamento,

        String nota) {
}
