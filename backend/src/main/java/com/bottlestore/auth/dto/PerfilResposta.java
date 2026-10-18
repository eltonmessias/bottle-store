package com.bottlestore.auth.dto;

import com.bottlestore.auth.PapelUtilizador;
import com.bottlestore.auth.Perfil;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Perfil do utilizador.
 *
 * <p>O frontend usa o {@code papel} para esconder o que a pessoa não pode
 * fazer — mas a decisão final é sempre do backend.
 */
public record PerfilResposta(
        UUID id,
        String nome,
        PapelUtilizador papel,
        boolean dono,
        /** Falso quando o dono lhe retirou a entrada na loja. */
        boolean ativo,
        OffsetDateTime criadoEm) {

    public static PerfilResposta de(Perfil perfil) {
        return new PerfilResposta(
                perfil.getId(),
                perfil.getNome(),
                perfil.getPapel(),
                perfil.eDono(),
                perfil.isAtivo(),
                perfil.getCriadoEm());
    }
}
