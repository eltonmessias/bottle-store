package com.bottlestore.auth.dto;

import com.bottlestore.auth.PapelUtilizador;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Dar entrada na loja a alguem, feito pelo dono.
 *
 * <p>O {@code id} desapareceu daqui: era o do utilizador no Supabase Auth, que
 * o dono tinha de ir copiar a outra consola. Agora o backend gera-o, e o dono
 * so precisa de dizer o email, uma password inicial e o papel.
 *
 * @param password password inicial, para quem a recebe mudar depois em
 *                 {@code PUT /api/me/password}
 * @param papel    {@code dono}, {@code gerente} ou {@code caixa}
 */
public record PerfilPedido(
        @NotBlank(message = "O email é obrigatório.")
        @Email(message = "O email não parece válido.")
        @Size(max = 160, message = "O email não pode ter mais de 160 caracteres.")
        String email,

        @NotBlank(message = "A password inicial é obrigatória.")
        @Size(min = 10, max = 100,
                message = "A password tem de ter pelo menos 10 caracteres.")
        String password,

        @NotBlank(message = "O nome é obrigatório.")
        @Size(max = 120, message = "O nome não pode ter mais de 120 caracteres.")
        String nome,

        @NotNull(message = "O papel é obrigatório.")
        PapelUtilizador papel) {
}
