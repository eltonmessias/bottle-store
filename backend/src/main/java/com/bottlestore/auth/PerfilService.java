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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quem e quem na loja.
 *
 * <p>Responde a pergunta do inicio de cada pedido: quem es, e de que loja. O
 * token traz o {@code sub}, que e o {@code users.id}, e e aqui que se le o
 * papel, se confirma que a entrada nao foi retirada e se pousa a loja no
 * contexto.
 *
 * <p>Desde que a autenticacao passou a ser nossa, deixou de existir o caso
 * "autenticado mas sem perfil": um token so e emitido a quem tem perfil. Um
 * {@code sub} que nao corresponda a ninguem e um token forjado, ou de um perfil
 * apagado -- e nos dois casos a resposta e a mesma, nao entra.
 */
@Service
public class PerfilService {

    private static final Logger log = LoggerFactory.getLogger(PerfilService.class);

    private final PerfilRepository perfis;
    private final TenantRepository lojas;
    private final PasswordEncoder encriptador;

    public PerfilService(PerfilRepository perfis, TenantRepository lojas,
            PasswordEncoder encriptador) {
        this.perfis = perfis;
        this.lojas = lojas;
        this.encriptador = encriptador;
    }

    /**
     * Perfil correspondente ao token.
     *
     * <p>Devolve com a loja ja pousada no {@link ContextoDoTenant}: tudo o que
     * corre depois disto, no mesmo pedido, so ve as linhas dessa loja.
     *
     * @throws PerfilNaoRegistadoException se o token nao corresponde a ninguem
     *                                     que possa entrar
     */
    @Transactional(readOnly = true)
    public Perfil doToken(Jwt token) {
        UUID id = idDoToken(token);
        Perfil perfil = perfis.findById(id).orElseThrow(() -> {
            log.warn("Token com sub {} não corresponde a nenhum perfil.", id);
            return new PerfilNaoRegistadoException();
        });

        // Acesso retirado pelo dono: o perfil fica, para o historico manter o
        // nome de quem registou cada venda, mas a porta esta fechada. E lido a
        // cada pedido, por isso retirar o acesso vale no pedido seguinte -- nao
        // e preciso esperar que o token expire.
        if (!perfil.isAtivo()) {
            log.warn("Utilizador {} autenticou-se mas tem o acesso retirado.", id);
            throw new PerfilNaoRegistadoException();
        }

        // Uma loja suspensa continua a existir -- a divida dos clientes e o
        // historico de vendas nao se apagam por nao se pagar a conta -- mas
        // ninguem entra nela.
        Tenant loja = lojas.findById(perfil.getTenantId())
                .orElseThrow(PerfilNaoRegistadoException::new);
        if (!loja.estaAtiva()) {
            log.warn("Loja {} está {}: {} não entra.", loja.getId(), loja.getEstado(), id);
            throw new PerfilNaoRegistadoException();
        }

        ContextoDoTenant.definir(perfil.getTenantId());
        return perfil;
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
     * Da entrada na loja a alguem.
     *
     * <p>O dono escolhe o email, a password inicial e o papel. O perfil nasce
     * sempre na loja de quem o esta a criar: o {@code tenantId} vem do
     * contexto, nao do pedido, por isso nao ha como criar alguem na loja de
     * outro.
     *
     * <p>A password inicial e para ser mudada por quem a recebe, em
     * {@code PUT /api/me/password}. Nao ha como a forcar a isso, e nao vale a
     * pena finge-lo: numa loja de tres pessoas o dono diz-lhes a password em
     * voz alta e e isso que acontece.
     */
    @Transactional
    public Perfil criar(PerfilPedido pedido) {
        UUID tenantId = ContextoDoTenant.exigir();
        String email = pedido.email().trim();

        // O email e unico em TODAS as lojas, porque e por ele que se entra --
        // quem o escreve no ecra ainda nao disse a que loja pertence. Por isso
        // a verificacao nao e filtrada por loja, e a mensagem nao diz se o
        // email ja esta noutra loja: isso era contar o que nao e nosso.
        if (perfis.findByEmailIgnoreCase(email).isPresent()) {
            throw new RegraNegocioException("EMAIL_EM_USO",
                    "Já existe uma conta com este email.");
        }

        Perfil perfil = new Perfil(
                UUID.randomUUID(), tenantId, pedido.nome().trim(), pedido.papel());
        perfil.setEmail(email);
        perfil.setPasswordHash(encriptador.encode(pedido.password()));

        Perfil gravado = perfis.save(perfil);
        log.info("Perfil {} criado na loja {} com o papel {}.",
                gravado.getId(), tenantId, pedido.papel().getValorBd());
        return gravado;
    }

    /**
     * Retira a entrada na loja, sem apagar a pessoa.
     *
     * <p>Apagar o perfil nao e opcao: {@code sales.created_by} aponta para ele
     * e e o nome de quem registou cada venda. Depois disto a pessoa deixa de
     * entrar, no pedido seguinte.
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
}
