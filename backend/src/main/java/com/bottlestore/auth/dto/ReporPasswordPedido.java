package com.bottlestore.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * O dono repoe a password de quem a esqueceu.
 *
 * <p>E isto que substitui a recuperacao por email do Supabase. Numa loja de
 * tres pessoas e melhor assim: funciona sem rede e sem ninguem ter de ter
 * email.
 */
public record ReporPasswordPedido(
        @NotBlank(message = "A nova password é obrigatória.")
        @Size(min = 10, max = 100,
                message = "A nova password tem de ter pelo menos 10 caracteres.")
        String novaPassword) {
}
