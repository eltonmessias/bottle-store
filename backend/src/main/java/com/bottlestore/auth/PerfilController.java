package com.bottlestore.auth;

import com.bottlestore.auth.dto.PerfilPedido;
import com.bottlestore.auth.dto.PerfilResposta;
import com.bottlestore.common.PaginaResposta;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Quem sou eu, e gestao dos utilizadores da loja. */
@RestController
public class PerfilController {

    private final PerfilService servico;

    public PerfilController(PerfilService servico) {
        this.servico = servico;
    }

    /**
     * Perfil de quem está autenticado. É o primeiro pedido que o frontend faz
     * depois do login, para saber o nome e o papel.
     */
    @GetMapping("/api/me")
    public PerfilResposta eu(@AuthenticationPrincipal Jwt token) {
        return PerfilResposta.de(servico.porId(PerfilService.idDoToken(token)));
    }

    @GetMapping("/api/profiles")
    @PreAuthorize("hasRole('DONO')")
    public PaginaResposta<PerfilResposta> listar(@PageableDefault(size = 50) Pageable paginacao) {
        return PaginaResposta.de(servico.listar(paginacao), PerfilResposta::de);
    }

    /**
     * Registra um funcionário que já existe no Supabase Auth.
     *
     * <p>O id é o do utilizador no Supabase (Authentication → Users). É assim
     * que se dá acesso a alguém sem o backend precisar da chave de serviço do
     * Supabase.
     */
    @PostMapping("/api/profiles")
    @PreAuthorize("hasRole('DONO')")
    public PerfilResposta registar(@Valid @RequestBody PerfilPedido pedido) {
        return PerfilResposta.de(servico.guardar(pedido));
    }

    /** Muda o papel de um utilizador. A loja nunca pode ficar sem dono. */
    /**
     * Retira a entrada na loja. O perfil fica, porque e dele que vem o nome de
     * quem registou cada venda.
     */
    @DeleteMapping("/api/profiles/{id}")
    @PreAuthorize("hasRole('DONO')")
    public PerfilResposta retirarAcesso(@PathVariable UUID id) {
        return PerfilResposta.de(servico.retirarAcesso(id));
    }

    /** Devolve a entrada a quem a tinha perdido. */
    @PostMapping("/api/profiles/{id}/reactivate")
    @PreAuthorize("hasRole('DONO')")
    public PerfilResposta devolverAcesso(@PathVariable UUID id) {
        return PerfilResposta.de(servico.devolverAcesso(id));
    }

    @PutMapping("/api/profiles/{id}/papel")
    @PreAuthorize("hasRole('DONO')")
    public PerfilResposta mudarPapel(@PathVariable UUID id,
            @RequestParam PapelUtilizador papel) {
        return PerfilResposta.de(servico.mudarPapel(id, papel));
    }
}
