package com.bottlestore.stock.dto;

import com.bottlestore.stock.TipoMovimento;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Pedido para registar uma entrada de mercadoria ou um ajuste de stock.
 *
 * <p>A quantidade pode vir num nivel de venda (ex.: 2 caixas) — nesse caso o
 * backend converte para unidades base multiplicando pelo {@code fator_base} do
 * nivel. Sem {@code nivelId}, a quantidade ja esta em unidades base.
 *
 * @param id         uuid gerado no cliente; reenviar o mesmo id nunca duplica o
 *                   movimento. Se vier vazio, o servidor gera um
 * @param tipo       apenas {@code entrada} ou {@code ajuste}; vendas e
 *                   devolucoes sao criadas pelo fluxo de vendas
 * @param quantidade positiva numa entrada; num ajuste pode ser negativa
 */
public record MovimentoPedido(
        UUID id,

        @NotNull(message = "O produto é obrigatório.")
        UUID produtoId,

        @NotNull(message = "O tipo de movimento é obrigatório.")
        TipoMovimento tipo,

        UUID nivelId,

        @NotNull(message = "A quantidade é obrigatória.")
        @Digits(integer = 9, fraction = 3,
                message = "A quantidade admite no máximo 3 casas decimais.")
        BigDecimal quantidade,

        @Size(max = 200, message = "A nota não pode ter mais de 200 caracteres.")
        String nota) {
}
