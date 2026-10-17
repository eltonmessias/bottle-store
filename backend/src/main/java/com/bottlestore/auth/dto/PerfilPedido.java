package com.bottlestore.auth.dto;

import com.bottlestore.auth.PapelUtilizador;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Registo de uma pessoa da loja, feito pelo dono.
 *
 * @param id    id do utilizador no Supabase Auth (o mesmo que vem no
 *              {@code sub} do token). Encontra-se em Authentication → Users
 * @param papel {@code dono}, {@code gerente} ou {@code caixa}
 */
public record PerfilPedido(
        @NotNull(message = "O id do utilizador é obrigatório.")
        UUID id,

        @NotBlank(message = "O nome é obrigatório.")
        @Size(max = 120, message = "O nome não pode ter mais de 120 caracteres.")
        String nome,

        @NotNull(message = "O papel é obrigatório.")
        PapelUtilizador papel) {
}
