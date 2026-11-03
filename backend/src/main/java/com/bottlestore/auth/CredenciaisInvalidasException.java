package com.bottlestore.auth;

import com.bottlestore.common.RegraNegocioException;

/**
 * Email ou password errados.
 *
 * <p>A mensagem e deliberadamente vaga, e e a MESMA para email que nao existe e
 * para password errada. Dizer "este email nao existe" entrega a quem tenta a
 * lista de quem trabalha na loja, uma tentativa de cada vez.
 */
public class CredenciaisInvalidasException extends RegraNegocioException {

    public static final String CODIGO = "CREDENCIAIS_INVALIDAS";

    public CredenciaisInvalidasException() {
        super(CODIGO, "Email ou password errados.");
    }
}
