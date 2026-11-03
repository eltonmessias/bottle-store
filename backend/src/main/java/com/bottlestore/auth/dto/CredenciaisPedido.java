package com.bottlestore.auth.dto;

import jakarta.validation.constraints.NotBlank;

/** Email e password de quem quer entrar. */
public record CredenciaisPedido(
        @NotBlank(message = "O email é obrigatório.")
        String email,

        @NotBlank(message = "A password é obrigatória.")
        String password) {
}
