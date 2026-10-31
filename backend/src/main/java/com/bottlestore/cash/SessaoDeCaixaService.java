package com.bottlestore.cash;

import com.bottlestore.auth.PapelUtilizador;
import com.bottlestore.auth.Perfil;
import com.bottlestore.common.Datas;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.tenant.ContextoDoTenant;
import com.bottlestore.tenant.Tenant;
import com.bottlestore.tenant.TenantRepository;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Abre, estica e fecha a caixa.
 *
 * <p>As regras da loja, por palavras: so o dono abre; a caixa fecha-se por si
 * a hora que a loja definir; depois disso o dono pode estica-la por mais umas
 * horas; e pode fecha-la a mao a qualquer momento. O dono nunca e barrado por
 * ela.
 */
@Service
public class SessaoDeCaixaService {

    /**
     * Teto do que se pode esticar de uma vez.
     *
     * <p>Doze horas e ja o dia seguinte. Esticar mais do que isto nao e
     * esticar, e esquecer-se de fechar -- e o que se quer evitar e exactamente
     * a caixa que fica aberta uma semana porque alguem escreveu 200.
     */
    private static final int MAXIMO_DE_HORAS_A_ESTICAR = 12;

    private static final Logger log = LoggerFactory.getLogger(SessaoDeCaixaService.class);

    private final SessaoDeCaixaRepository sessoes;
    private final TenantRepository lojas;

    public SessaoDeCaixaService(SessaoDeCaixaRepository sessoes, TenantRepository lojas) {
        this.sessoes = sessoes;
        this.lojas = lojas;
    }

    // ------------------------------------------------------------------ guarda

    /**
     * Barra quem nao e dono quando a caixa nao esta aberta.
     *
     * <p>Corre a cada pedido, na autenticacao. Tem a sua propria transacao de
     * proposito: o {@code @TenantId} e lido pelo Hibernate quando a sessao
     * abre, e a transacao que descobre o perfil abre antes de a loja ser
     * conhecida. Chamado de la dentro, isto consultava a loja nenhuma e a
     * caixa estaria sempre fechada.
     *
     * @throws CaixaFechadaException se a caixa nao esta aberta e o papel nao e
     *                               o de dono
     */
    @Transactional(readOnly = true)
    public void exigirCaixaAberta(Perfil perfil) {
        if (perfil.getPapel() == PapelUtilizador.DONO) {
            return;
        }
        if (aberta().isEmpty()) {
            log.debug("Caixa fechada: {} ({}) nao entra.",
                    perfil.getNome(), perfil.getPapel().getValorBd());
            throw new CaixaFechadaException();
        }
    }

    // ----------------------------------------------------------------- leitura

    /** A sessao aberta agora, se houver. */
    @Transactional(readOnly = true)
    public Optional<SessaoDeCaixa> aberta() {
        return sessoes.findByFechadaEmIsNull()
                .filter(sessao -> sessao.estaAberta(OffsetDateTime.now()));
    }

    /**
     * A sessao de que a loja dispoe agora -- aberta ou expirada.
     *
     * <p>Diferente de {@link #aberta()}: e esta que o ecra do dono mostra, para
     * ele ver que expirou as 18h e poder estica-la. Dizer-lhe so "nao ha
     * sessao" mandava-o abrir outra, e a que expirou e que tem o historico do
     * dia.
     */
    @Transactional(readOnly = true)
    public Optional<SessaoDeCaixa> atual() {
        return sessoes.findByFechadaEmIsNull();
    }

    @Transactional(readOnly = true)
    public Page<SessaoDeCaixa> historico(Pageable paginacao) {
        return sessoes.findAllByOrderByAbertaEmDesc(paginacao);
    }

    // ----------------------------------------------------------------- escrita

    /**
     * Abre a caixa.
     *
     * <p>A janela vai ate a proxima vez que der a hora de fecho da loja. Aberta
     * as 7h com fecho as 18h, dura o dia; aberta as 19h, dura ate as 18h de
     * amanha -- e uma noite inteira, e e de proposito: quem abre a caixa depois
     * da hora de fecho esta a vender fora de horas, e o fecho a mao continua a
     * uma tecla de distancia. A alternativa era recusar-lhe a abertura.
     */
    @Transactional
    public SessaoDeCaixa abrir(UUID abertaPor, String nota) {
        atual().ifPresent(sessao -> {
            throw new RegraNegocioException("CAIXA_JA_ABERTA",
                    sessao.expirou(OffsetDateTime.now())
                            ? "A caixa de hoje expirou mas não foi fechada. "
                                    + "Estica-a ou fecha-a antes de abrir outra."
                            : "A caixa já está aberta.");
        });

        OffsetDateTime agora = OffsetDateTime.now();
        SessaoDeCaixa sessao = new SessaoDeCaixa(abertaPor, agora, proximoFecho(agora));
        sessao.setNota(textoOuNulo(nota));

        SessaoDeCaixa gravada = sessoes.save(sessao);
        log.info("Caixa aberta por {} até {}.", abertaPor, gravada.getExpiraEm());
        return gravada;
    }

    /**
     * Estica a janela por mais {@code horas}.
     *
     * <p>Conta a partir do momento mais tarde entre agora e a hora a que
     * expirava. Esticar duas horas as 17h50 da-lhe ate as 20h, nao ate as
     * 19h50: quem diz "mais duas horas" quer duas horas a mais do que o
     * previsto. Esticar duas horas as 19h, com ela expirada desde as 18h,
     * da-lhe ate as 21h -- a partir de agora, porque a hora que passou nao
     * volta.
     */
    @Transactional
    public SessaoDeCaixa esticar(int horas, UUID quem) {
        if (horas < 1 || horas > MAXIMO_DE_HORAS_A_ESTICAR) {
            throw new RegraNegocioException("HORAS_INVALIDAS",
                    "Pode esticar a caixa entre 1 e %d horas de cada vez."
                            .formatted(MAXIMO_DE_HORAS_A_ESTICAR));
        }

        SessaoDeCaixa sessao = atual().orElseThrow(() -> new RegraNegocioException(
                "CAIXA_FECHADA",
                "Não há caixa para esticar. Abre a caixa primeiro."));

        OffsetDateTime agora = OffsetDateTime.now();
        OffsetDateTime partida = sessao.getExpiraEm().isAfter(agora) ? sessao.getExpiraEm() : agora;
        sessao.setExpiraEm(partida.plusHours(horas));

        log.info("Caixa esticada por {} em {}h, até {}.", quem, horas, sessao.getExpiraEm());
        return sessao;
    }

    /**
     * Fecha a caixa a mao.
     *
     * <p>Fechar uma caixa ja fechada nao faz nada: um segundo toque, ou um
     * reenvio, nao reescreve quem a fechou nem a hora.
     */
    @Transactional
    public SessaoDeCaixa fechar(UUID quem, String nota) {
        SessaoDeCaixa sessao = atual().orElseThrow(() -> new RegraNegocioException(
                "CAIXA_FECHADA", "A caixa já está fechada."));

        sessao.setFechadaPor(quem);
        sessao.setFechadaEm(OffsetDateTime.now());
        if (textoOuNulo(nota) != null) {
            sessao.setNota(nota.trim());
        }

        log.info("Caixa fechada por {}.", quem);
        return sessao;
    }

    // ----------------------------------------------------------------- auxilio

    /**
     * A proxima vez que der a hora de fecho da loja, na hora de Maputo.
     *
     * <p>A hora vem da loja e nao do codigo: 18h e a hora desta loja, e a
     * primeira que venda ate as 22h nao devia obrigar a mexer no codigo.
     */
    private OffsetDateTime proximoFecho(OffsetDateTime agora) {
        LocalTime horaDeFecho = lojaAtual().getHoraDeFecho();
        ZonedDateTime local = agora.atZoneSameInstant(Datas.FUSO_DO_NEGOCIO);
        ZonedDateTime fecho = local.with(horaDeFecho);
        if (!fecho.isAfter(local)) {
            fecho = fecho.plusDays(1);
        }
        return fecho.toOffsetDateTime();
    }

    private Tenant lojaAtual() {
        UUID loja = ContextoDoTenant.exigir();
        return lojas.findById(loja).orElseThrow(() -> new IllegalStateException(
                "A loja do pedido não existe: " + loja));
    }

    private static String textoOuNulo(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }
}
