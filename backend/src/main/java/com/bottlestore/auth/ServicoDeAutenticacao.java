package com.bottlestore.auth;

import com.bottlestore.auth.dto.PasswordPedido;
import com.bottlestore.auth.dto.ReporPasswordPedido;
import com.bottlestore.auth.dto.TokenResposta;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.tenant.Tenant;
import com.bottlestore.tenant.TenantRepository;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Entrar na loja, e trocar passwords.
 *
 * <p>A loja deixou de depender de ninguem para abrir: o email e a password
 * vivem na tabela {@code users} (a password em BCrypt, nunca em claro) e o
 * token e assinado por nos, com uma chave que esta no {@code .env}.
 */
@Service
public class ServicoDeAutenticacao {

    /**
     * Emissor dos nossos tokens.
     *
     * <p>Validado a entrada tambem: um token bem assinado mas emitido para
     * outra coisa nao serve aqui.
     */
    public static final String EMISSOR = "bottle-store";

    /**
     * Hash de uma password que nao e de ninguem.
     *
     * <p>Serve para gastar o mesmo tempo quando o email nao existe. Sem isto, a
     * resposta a um email desconhecido vinha num milissegundo e a de uma
     * password errada em duzentos -- e essa diferenca diz a quem tenta quais os
     * emails que existem, por muito igual que a mensagem seja.
     */
    private static final String HASH_DE_NINGUEM =
            "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

    private static final Logger log = LoggerFactory.getLogger(ServicoDeAutenticacao.class);

    private final PerfilRepository perfis;
    private final TenantRepository lojas;
    private final PasswordEncoder encriptador;
    private final JwtEncoder emissor;
    private final TravaoDeTentativas travao;
    private final long duracaoHoras;

    public ServicoDeAutenticacao(PerfilRepository perfis, TenantRepository lojas,
            PasswordEncoder encriptador, JwtEncoder emissor, TravaoDeTentativas travao,
            @Value("${app.auth.duracao-horas}") long duracaoHoras) {
        this.perfis = perfis;
        this.lojas = lojas;
        this.encriptador = encriptador;
        this.emissor = emissor;
        this.travao = travao;
        this.duracaoHoras = duracaoHoras;
    }

    /**
     * Email e password certos devolvem um token; errados, sempre a mesma recusa.
     *
     * @throws CredenciaisInvalidasException se nao bate, por qualquer razao
     */
    @Transactional(readOnly = true)
    public TokenResposta entrar(String email, String password) {
        travao.exigirQuePodeTentar(email);

        Optional<Perfil> encontrado = perfis.findByEmailIgnoreCase(email.trim());
        if (!confere(encontrado, password)) {
            travao.falhou(email);
            throw new CredenciaisInvalidasException();
        }

        Perfil perfil = encontrado.orElseThrow();

        // A partir daqui a password esta certa, e as recusas ja podem explicar
        // porque: nao ha nada a esconder de quem provou quem e.
        if (!perfil.isAtivo()) {
            log.warn("{} entrou com a password certa mas tem o acesso retirado.", perfil.getId());
            throw new RegraNegocioException("ACESSO_RETIRADO",
                    "A sua entrada nesta loja foi retirada. Fale com o dono.");
        }

        Tenant loja = lojas.findById(perfil.getTenantId())
                .orElseThrow(() -> new IllegalStateException(
                        "Perfil sem loja: " + perfil.getId()));
        if (!loja.estaAtiva()) {
            throw new RegraNegocioException("LOJA_SUSPENSA",
                    "Esta loja está suspensa. Fale com quem a administra.");
        }

        travao.correu(email);
        return token(perfil);
    }

    /**
     * Compara a password, gastando o mesmo tempo quando o email nao existe.
     *
     * <p>O {@code encode} de um hash de ninguem e o truque: corre o BCrypt
     * igual, falha igual, e demora igual.
     */
    private boolean confere(Optional<Perfil> perfil, String password) {
        String hash = perfil.map(Perfil::getPasswordHash).orElse(null);
        if (hash == null || hash.isBlank()) {
            encriptador.matches(password, HASH_DE_NINGUEM);
            return false;
        }
        return encriptador.matches(password, hash);
    }

    private TokenResposta token(Perfil perfil) {
        Instant agora = Instant.now();
        Instant expira = agora.plus(duracaoHoras, ChronoUnit.HOURS);

        JwtClaimsSet dados = JwtClaimsSet.builder()
                .issuer(EMISSOR)
                .subject(perfil.getId().toString())
                .issuedAt(agora)
                .expiresAt(expira)
                // Informativos: quem decide o papel e a tabela, a cada pedido.
                // Estao aqui so para quem depurar um token saber de quem e.
                .claim("nome", perfil.getNome())
                .claim("papel", perfil.getPapel().getValorApi())
                .build();

        String valor = emissor.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), dados)).getTokenValue();

        return new TokenResposta(valor,
                OffsetDateTime.ofInstant(expira, ZoneOffset.UTC),
                com.bottlestore.auth.dto.PerfilResposta.de(perfil));
    }

    // ---------------------------------------------------------------- passwords

    /** Cada um muda a sua, dando a antiga. */
    @Transactional
    public void mudarAPropria(UUID id, PasswordPedido pedido) {
        Perfil perfil = perfis.findById(id)
                .orElseThrow(CredenciaisInvalidasException::new);

        if (!confere(Optional.of(perfil), pedido.passwordAtual())) {
            throw new CredenciaisInvalidasException();
        }
        perfil.setPasswordHash(encriptador.encode(pedido.novaPassword()));
        log.info("{} mudou a própria password.", id);
    }

    /**
     * O dono repoe a de quem a esqueceu.
     *
     * <p>Substitui a recuperacao por email. O {@code tenantId} vem do contexto
     * dentro do {@code PerfilService}, por isso o dono de uma loja nao alcanca
     * ninguem de outra.
     */
    @Transactional
    public void repor(Perfil perfil, ReporPasswordPedido pedido) {
        perfil.setPasswordHash(encriptador.encode(pedido.novaPassword()));
        log.info("Password de {} reposta pelo dono.", perfil.getId());
    }
}
