package com.bottlestore.tenant;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Garante que a loja de um pedido nao sobrevive ao pedido.
 *
 * <p>Quem poe a loja no contexto e o {@code ConversorDeTokenParaPapel}, que
 * ja tem o perfil em mao durante a autenticacao -- assim nao ha uma segunda
 * ida a base so para isto. O que falta e limpar, e e esse o trabalho deste
 * filtro.
 *
 * <p>Porque e que nao limpa quem poe: o servidor reaproveita threads. Se um
 * pedido acabar em excepcao antes de limpar, a loja dele ficava pousada na
 * thread e o pedido seguinte -- de outra pessoa, de outra loja -- herdava-a.
 * Este filtro esta o mais a fora possivel e limpa num {@code finally}, por
 * isso nao ha caminho de saida que o evite.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class FiltroDeTenant extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest pedido, HttpServletResponse resposta,
            FilterChain cadeia) throws ServletException, IOException {
        // Repor, nao apagar. Num pedido a serio nao ha nada para repor e o
        // efeito e o mesmo; num teste que pousou a loja antes de chamar a API,
        // apagar deixava-o sem contexto a meio do que estava a fazer. Repor e
        // a disciplina certa de qualquer forma: este filtro nao e dono do que
        // encontrou, so do que a cadeia puser.
        java.util.UUID anterior = ContextoDoTenant.atual().orElse(null);
        try {
            cadeia.doFilter(pedido, resposta);
        } finally {
            if (anterior == null) {
                ContextoDoTenant.limpar();
            } else {
                ContextoDoTenant.definir(anterior);
            }
        }
    }
}
