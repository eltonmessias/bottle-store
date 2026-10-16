package com.bottlestore.category.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Dados para criar uma categoria. */
public record CategoriaPedido(
        @NotBlank(message = "O nome da categoria é obrigatório.")
        @Size(max = 80, message = "O nome da categoria não pode ter mais de 80 caracteres.")
        String nome) {
}
