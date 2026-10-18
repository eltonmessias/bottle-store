package com.bottlestore.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Cliente a criar ou a editar.
 *
 * @param nome     como se chama; e por aqui que se procura no balcao
 * @param telefone opcional, mas e o que serve para cobrar uma divida
 * @param nota     o que convem lembrar sobre este cliente
 */
public record ClientePedido(
        @NotBlank(message = "O nome do cliente é obrigatório.")
        @Size(max = 120, message = "O nome não pode ter mais de 120 caracteres.")
        String nome,

        @Size(max = 40, message = "O telefone não pode ter mais de 40 caracteres.")
        String telefone,

        @Size(max = 500, message = "A nota não pode ter mais de 500 caracteres.")
        String nota) {
}
