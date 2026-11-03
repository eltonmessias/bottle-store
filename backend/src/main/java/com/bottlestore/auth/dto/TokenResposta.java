package com.bottlestore.auth.dto;

import java.time.OffsetDateTime;

/**
 * O que a entrada devolve.
 *
 * <p>Leva o perfil junto para o ecra nao ter de pedir {@code /api/me} logo a
 * seguir: quem acaba de entrar quer ver o balcao, nao esperar por dois pedidos
 * encadeados numa rede fraca.
 *
 * @param expiraEm quando o token deixa de valer, para o ecra poder avisar
 *                 antes de a pessoa perder uma venda a meio
 */
public record TokenResposta(
        String token,
        OffsetDateTime expiraEm,
        PerfilResposta perfil) {
}
