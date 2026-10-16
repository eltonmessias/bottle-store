package com.bottlestore.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

/**
 * Quem esta a fazer o pedido.
 *
 * <p>Serve para preencher o {@code criado_por} das vendas e dos movimentos de
 * stock: cada operacao fica ligada a quem a fez.
 */
@Component
public class UtilizadorAtual {

    /** Id do utilizador, ou vazio se o pedido nao estiver autenticado. */
    public Optional<UUID> id() {
        Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
        if (autenticacao == null || !(autenticacao.getPrincipal() instanceof Jwt token)) {
            return Optional.empty();
        }
        try {
            return Optional.of(UUID.fromString(token.getSubject()));
        } catch (IllegalArgumentException | NullPointerException excecao) {
            return Optional.empty();
        }
    }

    /** Id do utilizador, ou {@code null} — para passar a quem aceita nulo. */
    public UUID idOuNulo() {
        return id().orElse(null);
    }
}
