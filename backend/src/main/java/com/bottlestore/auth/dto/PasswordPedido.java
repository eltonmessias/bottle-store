package com.bottlestore.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Mudar a propria password.
 *
 * <p>Pede a antiga de proposito: um telemovel deixado em cima do balcao, com a
 * sessao aberta, nao deve servir para trocar a password e ficar com a conta.
 */
public record PasswordPedido(
        @NotBlank(message = "A password atual é obrigatória.")
        String passwordAtual,

        @NotBlank(message = "A nova password é obrigatória.")
        @Size(min = 10, max = 100,
                message = "A nova password tem de ter pelo menos 10 caracteres.")
        String novaPassword) {
}
