package com.bottlestore.auth;

import com.bottlestore.auth.dto.CredenciaisPedido;
import com.bottlestore.auth.dto.PasswordPedido;
import com.bottlestore.auth.dto.ReporPasswordPedido;
import com.bottlestore.auth.dto.TokenResposta;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Entrar na loja, e trocar passwords.
 *
 * <p>Nao ha endpoint de saida: o token e apatrida, e sair e apaga-lo no
 * dispositivo. Retirar a entrada a alguem faz-se em {@code /api/profiles}, e
 * vale no pedido seguinte -- o papel e o acesso sao lidos da base a cada
 * pedido, nao do token.
 */
@RestController
public class AutenticacaoController {

    private final ServicoDeAutenticacao servico;
    private final PerfilService perfis;

    public AutenticacaoController(ServicoDeAutenticacao servico, PerfilService perfis) {
        this.servico = servico;
        this.perfis = perfis;
    }

    /** A única porta aberta sem token. */
    @PostMapping("/api/auth/login")
    public TokenResposta entrar(@Valid @RequestBody CredenciaisPedido pedido) {
        return servico.entrar(pedido.email(), pedido.password());
    }

    /** Mudar a própria password, dando a antiga. */
    @PutMapping("/api/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mudarAMinha(@AuthenticationPrincipal Jwt token,
            @Valid @RequestBody PasswordPedido pedido) {
        servico.mudarAPropria(PerfilService.idDoToken(token), pedido);
    }

    /**
     * O dono repõe a password de quem a esqueceu.
     *
     * <p>O perfil é carregado pelo {@code PerfilService}, que filtra pela loja
     * do pedido: o dono de uma loja não chega a ninguém de outra.
     */
    @PutMapping("/api/profiles/{id}/password")
    @PreAuthorize("hasRole('DONO')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void repor(@PathVariable UUID id, @Valid @RequestBody ReporPasswordPedido pedido) {
        servico.repor(perfis.porId(id), pedido);
    }
}
