package com.bottlestore.product.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Dados para criar ou editar um produto com os seus niveis de venda.
 *
 * @param nome         nome do produto
 * @param categoriaId  categoria, opcional
 * @param unidadeBase  nome da menor unidade vendida (ex.: "unidade", "maço")
 * @param stockInicial stock de arranque na unidade base; numa edicao, mantem-se
 *                     se vier vazio
 * @param stockMinimo  limite do alerta de stock baixo, na unidade base
 * @param niveis       1 a 3 niveis de venda, cada um com os seus precos
 */
public record ProdutoPedido(
        @NotBlank(message = "O nome do produto é obrigatório.")
        @Size(max = 120, message = "O nome do produto não pode ter mais de 120 caracteres.")
        String nome,

        UUID categoriaId,

        @NotBlank(message = "A unidade base é obrigatória.")
        @Size(max = 40, message = "A unidade base não pode ter mais de 40 caracteres.")
        String unidadeBase,

        @PositiveOrZero(message = "O stock inicial não pode ser negativo.")
        @Digits(integer = 9, fraction = 3,
                message = "O stock inicial admite no máximo 3 casas decimais.")
        BigDecimal stockInicial,

        @PositiveOrZero(message = "O stock mínimo não pode ser negativo.")
        @Digits(integer = 9, fraction = 3,
                message = "O stock mínimo admite no máximo 3 casas decimais.")
        BigDecimal stockMinimo,

        @NotNull(message = "O produto precisa de pelo menos um nível de venda.")
        @Size(min = 1, max = 3, message = "Um produto tem de ter entre 1 e 3 níveis de venda.")
        @Valid
        List<NivelPedido> niveis) {
}
