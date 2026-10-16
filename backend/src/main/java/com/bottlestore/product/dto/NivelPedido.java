package com.bottlestore.product.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Um nivel de venda no pedido de criacao ou edicao de um produto.
 *
 * @param id          id do nivel a manter numa edicao; vazio cria um nivel novo
 * @param nome        ex.: "Caixa", "Maço", "Unidade"
 * @param fatorBase   quantas unidades base vale 1 deste nivel (a unidade vale 1)
 * @param precoCompra custo deste nivel
 * @param precoVenda  preco de venda deste nivel
 * @param ordem       ordem de apresentacao, do maior nivel para o menor
 */
public record NivelPedido(
        UUID id,

        @NotBlank(message = "O nome do nível é obrigatório.")
        @Size(max = 40, message = "O nome do nível não pode ter mais de 40 caracteres.")
        String nome,

        @NotNull(message = "O fator base é obrigatório.")
        @DecimalMin(value = "0.001", message = "O fator base tem de ser maior do que zero.")
        @Digits(integer = 9, fraction = 3,
                message = "O fator base admite no máximo 3 casas decimais.")
        BigDecimal fatorBase,

        @NotNull(message = "O preço de compra é obrigatório.")
        @PositiveOrZero(message = "O preço de compra não pode ser negativo.")
        @Digits(integer = 10, fraction = 2,
                message = "O preço de compra admite no máximo 2 casas decimais.")
        BigDecimal precoCompra,

        @NotNull(message = "O preço de venda é obrigatório.")
        @PositiveOrZero(message = "O preço de venda não pode ser negativo.")
        @Digits(integer = 10, fraction = 2,
                message = "O preço de venda admite no máximo 2 casas decimais.")
        BigDecimal precoVenda,

        Integer ordem) {

    public int ordemOuZero() {
        return ordem == null ? 0 : ordem;
    }
}
