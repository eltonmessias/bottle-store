package com.bottlestore.sale.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Uma linha do carrinho.
 *
 * @param nivelId    nivel em que se esta a vender (caixa, maco, unidade)
 * @param quantidade quantos deste nivel; o backend converte para unidades base
 */
public record ItemPedido(
        @NotNull(message = "O produto é obrigatório.")
        UUID produtoId,

        @NotNull(message = "O nível de venda é obrigatório.")
        UUID nivelId,

        @NotNull(message = "A quantidade é obrigatória.")
        @DecimalMin(value = "0.001", message = "A quantidade tem de ser maior do que zero.")
        @Digits(integer = 9, fraction = 3,
                message = "A quantidade admite no máximo 3 casas decimais.")
        BigDecimal quantidade) {
}
