package com.bottlestore.cash;

import org.springframework.security.core.AuthenticationException;

/**
 * A conta tem acesso a loja, mas a caixa nao esta aberta.
 *
 * <p>E diferente de nao ter acesso, e a mensagem tem de o dizer: quem esta ao
 * balcao as 6h da manha nao precisa de ouvir que a conta dele tem problemas --
 * precisa de saber que a caixa ainda nao abriu e quem a abre.
 *
 * <p>Sai como 403 e nao 401 de proposito. Um 401 diz ao frontend "autentica-te
 * outra vez", e autenticar outra vez nao abre a caixa: dava uma volta infinita
 * entre o ecra de entrada e o mesmo erro.
 */
public class CaixaFechadaException extends AuthenticationException {

    public static final String CODIGO = "CAIXA_FECHADA";

    public CaixaFechadaException() {
        super("A caixa está fechada. Pede ao dono para a abrir.");
    }
}
