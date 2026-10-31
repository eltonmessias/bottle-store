package com.bottlestore.cash;

import com.bottlestore.auth.UtilizadorAtual;
import com.bottlestore.cash.dto.SessaoResposta;
import com.bottlestore.common.PaginaResposta;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * A caixa: abrir, esticar e fechar.
 *
 * <p>Tudo aqui e so do dono, e nao por zelo: e o que a loja decidiu. Se o
 * gerente pudesse abrir a caixa, a regra deixava de valer -- a caixa existe
 * precisamente para que vender depende de uma decisao do dono.
 *
 * <p>Quem nao e dono nunca chega a estes endpoints: fora da sessao nem entra,
 * e dentro dela o {@code @PreAuthorize} recusa-lhe o acesso.
 */
@RestController
public class SessaoDeCaixaController {

    private final SessaoDeCaixaService servico;
    private final UtilizadorAtual utilizador;

    public SessaoDeCaixaController(SessaoDeCaixaService servico, UtilizadorAtual utilizador) {
        this.servico = servico;
        this.utilizador = utilizador;
    }

    /**
     * Como esta a caixa agora.
     *
     * <p>Devolve a sessao expirada tambem, e nao apenas a aberta: e ela que o
     * dono estica as 18h05, e dizer-lhe "nao ha caixa" mandava-o abrir outra.
     */
    @GetMapping("/api/cash-session")
    @PreAuthorize("hasRole('DONO')")
    public SessaoResposta atual() {
        return servico.atual().map(SessaoResposta::de).orElseGet(SessaoResposta::fechada);
    }

    /** Abre a caixa. A janela vai até à hora de fecho da loja. */
    @PostMapping("/api/cash-session")
    @PreAuthorize("hasRole('DONO')")
    public SessaoResposta abrir(@RequestParam(required = false) String nota) {
        return SessaoResposta.de(servico.abrir(utilizador.idOuNulo(), nota));
    }

    /** Dá mais umas horas à caixa — mesmo depois de ela ter expirado. */
    @PostMapping("/api/cash-session/extend")
    @PreAuthorize("hasRole('DONO')")
    public SessaoResposta esticar(
            @RequestParam @Min(1) @Max(12) int horas) {
        return SessaoResposta.de(servico.esticar(horas, utilizador.idOuNulo()));
    }

    /** Fecha a caixa agora. Para voltar a vender, abre-se outra. */
    @PostMapping("/api/cash-session/close")
    @PreAuthorize("hasRole('DONO')")
    public SessaoResposta fechar(@RequestParam(required = false) String nota) {
        return SessaoResposta.de(servico.fechar(utilizador.idOuNulo(), nota));
    }

    /** O histórico das caixas, da mais recente para a mais antiga. */
    @GetMapping("/api/cash-session/history")
    @PreAuthorize("hasRole('DONO')")
    public PaginaResposta<SessaoResposta> historico(
            @PageableDefault(size = 30) Pageable paginacao) {
        return PaginaResposta.de(servico.historico(paginacao), SessaoResposta::de);
    }
}
