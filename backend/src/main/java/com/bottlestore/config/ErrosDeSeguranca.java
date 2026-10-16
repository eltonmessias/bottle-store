package com.bottlestore.config;

import com.bottlestore.auth.PerfilNaoRegistadoException;
import com.bottlestore.common.ErroResposta;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

/**
 * Faz com que os erros de autenticacao e de permissao tenham o mesmo corpo que
 * todos os outros erros da API: {@code { codigo, mensagem, detalhes }}, com a
 * mensagem em Portugues.
 */
@Component
public class ErrosDeSeguranca implements AuthenticationEntryPoint, AccessDeniedHandler {

    private final ObjectMapper json;

    public ErrosDeSeguranca(ObjectMapper json) {
        this.json = json;
    }

    /** Sem token, token invalido ou utilizador sem perfil. */
    @Override
    public void commence(HttpServletRequest pedido, HttpServletResponse resposta,
            AuthenticationException excecao) throws IOException {

        if (excecao instanceof PerfilNaoRegistadoException) {
            escrever(resposta, HttpStatus.UNAUTHORIZED,
                    ErroResposta.de(PerfilNaoRegistadoException.CODIGO, excecao.getMessage()));
            return;
        }
        escrever(resposta, HttpStatus.UNAUTHORIZED, ErroResposta.de(
                "NAO_AUTENTICADO", "Precisa de iniciar sessão para continuar."));
    }

    /** Autenticado, mas o papel não permite esta operação. */
    @Override
    public void handle(HttpServletRequest pedido, HttpServletResponse resposta,
            AccessDeniedException excecao) throws IOException {

        escrever(resposta, HttpStatus.FORBIDDEN, ErroResposta.de(
                "SEM_PERMISSAO", "Não tem permissão para esta operação."));
    }

    private void escrever(HttpServletResponse resposta, HttpStatus estado, ErroResposta corpo)
            throws IOException {
        resposta.setStatus(estado.value());
        resposta.setContentType(MediaType.APPLICATION_JSON_VALUE);
        resposta.setCharacterEncoding(StandardCharsets.UTF_8.name());
        resposta.getWriter().write(json.writeValueAsString(corpo));
    }
}
