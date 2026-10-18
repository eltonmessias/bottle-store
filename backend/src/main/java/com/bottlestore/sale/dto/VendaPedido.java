package com.bottlestore.sale.dto;

import com.bottlestore.sale.FormaPagamento;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Pedido de registo de uma venda.
 *
 * <p>O backend calcula o total, o troco e o lucro — o cliente nunca os envia,
 * para nao haver duas versoes da mesma conta.
 *
 * @param id             uuid gerado no cliente; reenviar o mesmo id devolve a
 *                       venda que ja existe, sem duplicar nem mexer no stock
 * @param desconto       valor em MT a descontar do total
 * @param valorRecebido  dinheiro entregue pelo cliente; obrigatorio no
 *                       pagamento em dinheiro, ignorado nas outras formas
 * @param clienteId      quem leva a mercadoria; obrigatorio no fiado, que
 *                       sem dono nao e divida de ninguem
 */
public record VendaPedido(
        UUID id,

        @NotEmpty(message = "A venda tem de ter pelo menos um item.")
        @Valid
        List<ItemPedido> itens,

        @PositiveOrZero(message = "O desconto não pode ser negativo.")
        @Digits(integer = 10, fraction = 2,
                message = "O desconto admite no máximo 2 casas decimais.")
        BigDecimal desconto,

        @NotNull(message = "A forma de pagamento é obrigatória.")
        FormaPagamento formaPagamento,

        @PositiveOrZero(message = "O valor recebido não pode ser negativo.")
        @Digits(integer = 10, fraction = 2,
                message = "O valor recebido admite no máximo 2 casas decimais.")
        BigDecimal valorRecebido,

        UUID clienteId) {

    public BigDecimal descontoOuZero() {
        return desconto == null ? BigDecimal.ZERO : desconto;
    }

    public boolean eFiado() {
        return formaPagamento == FormaPagamento.FIADO;
    }
}
