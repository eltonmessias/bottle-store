package com.bottlestore.auth;

import com.bottlestore.auth.dto.PerfilPedido;
import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.tenant.ContextoDoTenant;
import com.bottlestore.tenant.Tenant;
import com.bottlestore.tenant.TenantRepository;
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
 * <p>Quem entra tem de ter perfil, e o perfil diz a que loja pertence. E este
 * servico que responde a pergunta do inicio de cada pedido: quem es, e de que
 * loja.
 *
 * <p>Quem chega sem perfil:
 *
 * <ul>
 *   <li>se nao existe nenhuma loja, abre-se a primeira e fica dono dela --
 *       sem isto nao havia por onde comecar;
 *   <li>se {@code app.auth.auto-registo} esta ligado, abre uma loja propria --
 *       e o registo publico de um SaaS;
 *   <li>caso contrario, nao entra. Quem o deixa entrar e o dono da loja, que
 *       lhe cria o perfil primeiro.
 * </ul>
 */
@Service
public class PerfilService {

    private static final Logger log = LoggerFactory.getLogger(PerfilService.class);

    private final PerfilRepository perfis;
    private final TenantRepository lojas;
    private final boolean autoRegisto;

    public PerfilService(PerfilRepository perfis, TenantRepository lojas,
            @Value("${app.auth.auto-registo}") boolean autoRegisto) {
        this.perfis = perfis;
        this.lojas = lojas;
        this.autoRegisto = autoRegisto;
    }

    /**
     * Perfil correspondente ao token, criando-o quando as regras o permitem.
     *
     * <p>Devolve com a loja ja pousada no {@link ContextoDoTenant}: tudo o que
     * corre depois disto, no mesmo pedido, so ve as linhas dessa loja.
     *
     * @throws PerfilNaoRegistadoException se o utilizador nao tem perfil e nao
     *                                     pode ser criado automaticamente
     */
    @Transactional
    public Perfil doToken(Jwt token) {
        UUID authId = idDoToken(token);
        Perfil perfil = perfis.findByAuthId(authId)
                .orElseGet(() -> registarAutomaticamente(authId, token));

        // Acesso retirado pelo dono: o perfil fica, para o historico manter o
        // nome de quem registou cada venda, mas a porta esta fechada.
        if (!perfil.isAtivo()) {
            log.warn("Utilizador {} autenticou-se mas tem o acesso retirado.", authId);
            throw new PerfilNaoRegistadoException();
        }

        // Uma loja suspensa continua a existir -- a divida dos clientes e o
        // historico de vendas nao se apagam por nao se pagar a conta -- mas
        // ninguem entra nela.
        Tenant loja = lojas.findById(perfil.getTenantId())
                .orElseThrow(PerfilNaoRegistadoException::new);
        if (!loja.estaAtiva()) {
            log.warn("Loja {} esta {}: {} nao entra.", loja.getId(), loja.getEstado(), authId);
            throw new PerfilNaoRegistadoException();
        }

        ContextoDoTenant.definir(perfil.getTenantId());
        return perfil;
    }

    private Perfil registarAutomaticamente(UUID authId, Jwt token) {
        // "Ninguem entrou ainda" conta-se por utilizadores, nao por lojas: a
        // migracao V6 deixa uma loja criada com o historico todo dentro, por
        // isso lojas.count() nunca e zero e usa-lo aqui fechava a porta ao
        // primeiro dono -- que foi exactamente o que aconteceu.
        boolean sistemaVazio = perfis.count() == 0;
        if (!sistemaVazio && !autoRegisto) {
            log.warn("Utilizador {} autenticou-se mas não tem perfil registado.", authId);
            throw new PerfilNaoRegistadoException();
        }

        String nome = nomeDoToken(token);
        Tenant loja = sistemaVazio ? aLojaQueJaCaEsta(nome) : lojaNova(nome);

        Perfil perfil = new Perfil(authId, loja.getId(), nome, PapelUtilizador.DONO);
        perfil.setEmail(token.getClaimAsString("email"));
        perfil = perfis.save(perfil);

        log.info("Loja {} ({}) fica com {} como dono.", loja.getId(), loja.getNome(), authId);
        return perfil;
    }

    /**
     * A primeira pessoa a entrar fica dona da loja que ja esta na base.
     *
     * <p>E o caso de quem instala isto pela primeira vez, ou de quem vem de
     * antes de haver lojas: a V6 poe o historico todo numa loja, e quem entra
     * primeiro e quem manda nela. Abrir-lhe uma loja nova e vazia era
     * deixar-lhe os produtos e as vendas fora de alcance.
     *
     * <p>Com mais do que uma loja na base, nao se adivinha qual: abre-se uma.
     */
    private Tenant aLojaQueJaCaEsta(String nome) {
        var existentes = lojas.findAll();
        return existentes.size() == 1 ? existentes.get(0) : lojaNova(nome);
    }

    /** Uma loja nova, para quem se registou por si. */
    private Tenant lojaNova(String nome) {
        Tenant loja = lojas.save(new Tenant("Loja de " + nome));
        lojas.criarContador(loja.getId());
        return loja;
    }

    @Transactional(readOnly = true)
    public Perfil porId(UUID id) {
        return perfis.findByIdAndTenantId(id, ContextoDoTenant.exigir())
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Perfil não encontrado: " + id));
    }

    @Transactional(readOnly = true)
    public Page<Perfil> listar(Pageable paginacao) {
        return perfis.findByTenantIdOrderByNomeAsc(ContextoDoTenant.exigir(), paginacao);
    }

    /**
     * Registra, ou atualiza, o perfil de um utilizador que ja existe no Supabase
     * Auth. O {@code id} e o do utilizador no Supabase.
     *
     * <p>O perfil nasce sempre na loja de quem o esta a registar. Nao ha como
     * criar alguem na loja de outro: o {@code tenantId} vem do contexto, nao
     * do pedido.
     */
    @Transactional
    public Perfil guardar(PerfilPedido pedido) {
        UUID tenantId = ContextoDoTenant.exigir();
        Perfil perfil = perfis.findByIdAndTenantId(pedido.id(), tenantId)
                .orElseGet(() -> new Perfil(
                        pedido.id(), tenantId, pedido.nome().trim(), pedido.papel()));
        perfil.setNome(pedido.nome().trim());
        perfil.setPapel(pedido.papel());
        // Registar outra vez alguem a quem se tinha retirado o acesso devolve-o.
        perfil.setAtivo(true);
        return perfis.save(perfil);
    }

    /**
     * Retira a entrada na loja, sem apagar a pessoa.
     *
     * <p>Apagar o perfil nao e opcao: {@code sales.created_by} aponta para ele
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

    /** Donos desta loja que ainda entram. */
    private long contarDonos() {
        return perfis.countByTenantIdAndPapelAndAtivoTrue(
                ContextoDoTenant.exigir(), PapelUtilizador.DONO);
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
