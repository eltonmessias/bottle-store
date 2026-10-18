package com.bottlestore.auth;

import com.bottlestore.auth.dto.PerfilPedido;
import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Perfis dos utilizadores e a ponte com o Supabase Auth.
 *
 * <p>Quem entra tem de ter perfil. A primeira pessoa a entrar numa loja nova
 * fica dono — sem isto nao havia por onde comecar. Os restantes tem de ser
 * registados pelo dono, a nao ser que {@code app.auth.auto-registo} esteja
 * ligado.
 */
@Service
public class PerfilService {

    private static final Logger log = LoggerFactory.getLogger(PerfilService.class);

    private final PerfilRepository perfis;
    private final boolean autoRegisto;

    public PerfilService(PerfilRepository perfis,
            @Value("${app.auth.auto-registo}") boolean autoRegisto) {
        this.perfis = perfis;
        this.autoRegisto = autoRegisto;
    }

    /**
     * Perfil correspondente ao token, criando-o quando as regras o permitem.
     *
     * @throws PerfilNaoRegistadoException se o utilizador nao tem perfil e nao
     *                                     pode ser criado automaticamente
     */
    @Transactional
    public Perfil doToken(Jwt token) {
        UUID id = idDoToken(token);
        Perfil perfil = perfis.findById(id)
                .orElseGet(() -> registarAutomaticamente(id, token));

        // Acesso retirado pelo dono: o perfil fica, para o historico manter o
        // nome de quem registou cada venda, mas a porta esta fechada.
        if (!perfil.isAtivo()) {
            log.warn("Utilizador {} autenticou-se mas tem o acesso retirado.", id);
            throw new PerfilNaoRegistadoException();
        }
        return perfil;
    }

    private Perfil registarAutomaticamente(UUID id, Jwt token) {
        boolean primeiroDaLoja = perfis.count() == 0;
        if (!primeiroDaLoja && !autoRegisto) {
            log.warn("Utilizador {} autenticou-se mas não tem perfil registado.", id);
            throw new PerfilNaoRegistadoException();
        }

        PapelUtilizador papel = primeiroDaLoja
                ? PapelUtilizador.DONO
                : PapelUtilizador.CAIXA;

        Perfil perfil = perfis.save(new Perfil(id, nomeDoToken(token), papel));
        log.info("Perfil criado para {} com o papel {}.", id, papel.getValorBd());
        return perfil;
    }

    @Transactional(readOnly = true)
    public Perfil porId(UUID id) {
        return perfis.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Perfil não encontrado: " + id));
    }

    @Transactional(readOnly = true)
    public Page<Perfil> listar(Pageable paginacao) {
        return perfis.findAllByOrderByNomeAsc(paginacao);
    }

    /**
     * Registra, ou atualiza, o perfil de um utilizador que ja existe no Supabase
     * Auth. O {@code id} e o do utilizador no Supabase.
     */
    @Transactional
    public Perfil guardar(PerfilPedido pedido) {
        Perfil perfil = perfis.findById(pedido.id())
                .orElseGet(() -> new Perfil(pedido.id(), pedido.nome().trim(), pedido.papel()));
        perfil.setNome(pedido.nome().trim());
        perfil.setPapel(pedido.papel());
        // Registar outra vez alguem a quem se tinha retirado o acesso devolve-o.
        perfil.setAtivo(true);
        return perfis.save(perfil);
    }

    /**
     * Retira a entrada na loja, sem apagar a pessoa.
     *
     * <p>Apagar o perfil nao e opcao: {@code sales.criado_por} aponta para ele
     * e e o nome de quem registou cada venda. Depois disto a pessoa deixa de
     * entrar, mesmo que a conta no Supabase Auth continue a existir.
     */
    @Transactional
    public Perfil retirarAcesso(UUID id) {
        Perfil perfil = porId(id);
        if (perfil.eDono() && contarDonos() <= 1) {
            throw new RegraNegocioException("ULTIMO_DONO",
                    "Esta é a única conta de dono. Cria outro dono antes de retirar esta.");
        }
        perfil.setAtivo(false);
        return perfil;
    }

    /** Devolve a entrada a quem a tinha perdido. */
    @Transactional
    public Perfil devolverAcesso(UUID id) {
        Perfil perfil = porId(id);
        perfil.setAtivo(true);
        return perfil;
    }

    /** Impede a loja de ficar sem nenhum dono. */
    @Transactional
    public Perfil mudarPapel(UUID id, PapelUtilizador novoPapel) {
        Perfil perfil = porId(id);
        if (perfil.eDono() && novoPapel != PapelUtilizador.DONO && contarDonos() <= 1) {
            throw new RegraNegocioException("ULTIMO_DONO",
                    "Esta é a única conta de dono. Cria outro dono antes de mudar esta.");
        }
        perfil.setPapel(novoPapel);
        return perfil;
    }

    /** Donos que ainda entram: um dono sem acesso nao serve de nada a loja. */
    private long contarDonos() {
        return perfis.findAll().stream().filter(perfil -> perfil.eDono() && perfil.isAtivo())
                .count();
    }

    /** O id do utilizador vem no {@code sub} do token. */
    public static UUID idDoToken(Jwt token) {
        try {
            return UUID.fromString(token.getSubject());
        } catch (IllegalArgumentException | NullPointerException excecao) {
            throw new PerfilNaoRegistadoException();
        }
    }

    /**
     * Nome a mostrar: o que o utilizador tenha posto nos dados do Supabase, ou
     * o email, ou por fim a parte antes do @.
     */
    private static String nomeDoToken(Jwt token) {
        Object metadados = token.getClaim("user_metadata");
        if (metadados instanceof java.util.Map<?, ?> mapa) {
            Object nome = mapa.get("nome") != null ? mapa.get("nome") : mapa.get("full_name");
            if (nome instanceof String texto && !texto.isBlank()) {
                return texto.trim();
            }
        }
        String email = token.getClaimAsString("email");
        if (email != null && !email.isBlank()) {
            return email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
        }
        return "Utilizador";
    }
}
