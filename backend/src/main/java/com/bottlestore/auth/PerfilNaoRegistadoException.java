package com.bottlestore.auth;

import org.springframework.security.core.AuthenticationException;

/**
 * O token e valido, mas o utilizador nao tem perfil na tabela {@code profiles}.
 *
 * <p>Acontece quando alguem se registra no Supabase Auth sem o dono o ter
 * registado no negocio. E tratada como falha de autenticacao (401), com
 * mensagem clara em Portugues.
 */
public class PerfilNaoRegistadoException extends AuthenticationException {

    public static final String CODIGO = "PERFIL_NAO_REGISTADO";

    public PerfilNaoRegistadoException() {
        super("A sua conta ainda não está registada nesta loja. "
                + "Pede ao dono para te dar acesso.");
    }
}
