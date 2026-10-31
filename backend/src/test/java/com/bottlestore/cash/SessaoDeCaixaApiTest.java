package com.bottlestore.cash;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.TesteIntegracaoBase;
import com.bottlestore.auth.PapelUtilizador;
import com.bottlestore.auth.Perfil;
import com.bottlestore.auth.PerfilRepository;
import com.bottlestore.common.Datas;
import com.bottlestore.suporte.ChaveJwtDeTeste;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/**
 * A caixa: quem entra, quando, e quem decide.
 *
 * <p>As regras da loja, escritas aqui para nao se perderem:
 *
 * <ol>
 *   <li>So o dono abre a caixa.</li>
 *   <li>Fora dela, o caixa e o gerente NAO ENTRAM. O dono entra sempre.</li>
 *   <li>Fecha-se por si a hora que a loja definir (18h, aqui).</li>
 *   <li>Depois de expirada, o dono pode estica-la por mais umas horas.</li>
 *   <li>O dono pode fecha-la a qualquer momento.</li>
 * </ol>
 *
 * <p>A hora das 18h e simulada mexendo no {@code expires_at} directamente, e
 * nao esperando por ela: a validade da caixa e uma comparacao de datas, por
 * isso po-la no passado e exactamente o que as 18h fazem.
 */
@AutoConfigureMockMvc
@Transactional
@DisplayName("Sessão de caixa")
class SessaoDeCaixaApiTest extends TesteIntegracaoBase {

    private static final UUID DONO = UUID.fromString("00000000-0000-4000-8000-0000000000c1");
    private static final UUID GERENTE = UUID.fromString("00000000-0000-4000-8000-0000000000c2");
    private static final UUID CAIXA = UUID.fromString("00000000-0000-4000-8000-0000000000c3");

    @Autowired
    private MockMvc mvc;

    @Autowired
    private PerfilRepository perfis;

    @Autowired
    private SessaoDeCaixaRepository sessoes;

    @Autowired
    private JdbcTemplate jdbc;

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager em;

    @BeforeEach
    void osTresPapeis() {
        perfis.save(new Perfil(DONO, LOJA_DE_TESTE, "Dona Maria", PapelUtilizador.DONO));
        perfis.save(new Perfil(GERENTE, LOJA_DE_TESTE, "João", PapelUtilizador.GERENTE));
        perfis.save(new Perfil(CAIXA, LOJA_DE_TESTE, "Ana", PapelUtilizador.CAIXA));
        perfis.flush();
    }

    // ------------------------------------------------------------------ a porta

    @Nested
    @DisplayName("a porta")
    class APorta {

        @Test
        @DisplayName("com a caixa fechada, o caixa não entra")
        void oCaixaNaoEntra() throws Exception {
            mvc.perform(como(get("/api/me"), CAIXA))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_FECHADA"));
        }

        @Test
        @DisplayName("com a caixa fechada, o gerente também não entra")
        void oGerenteTambemNao() throws Exception {
            mvc.perform(como(get("/api/me"), GERENTE))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_FECHADA"));
        }

        @Test
        @DisplayName("o dono entra com a caixa fechada — nunca é barrado por ela")
        void oDonoEntraSempre() throws Exception {
            mvc.perform(como(get("/api/me"), DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.papel").value("dono"));
        }

        @Test
        @DisplayName("aberta a caixa, o caixa entra")
        void comACaixaAbertaOCaixaEntra() throws Exception {
            abrirComoDono();

            mvc.perform(como(get("/api/me"), CAIXA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.nome").value("Ana"));
        }

        @Test
        @DisplayName("passada a hora, deixa de entrar outra vez")
        void expiradaOCaixaNaoEntra() throws Exception {
            abrirComoDono();
            mvc.perform(como(get("/api/me"), CAIXA)).andExpect(status().isOk());

            darAHoraDeFecho();

            mvc.perform(como(get("/api/me"), CAIXA))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_FECHADA"));
        }
    }

    // ------------------------------------------------------------ quem decide

    @Nested
    @DisplayName("quem decide")
    class QuemDecide {

        @Test
        @DisplayName("o gerente não abre a caixa, mesmo com ela aberta")
        void oGerenteNaoAbre() throws Exception {
            abrirComoDono();

            mvc.perform(como(post("/api/cash-session/close"), GERENTE))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("SEM_PERMISSAO"));
        }

        @Test
        @DisplayName("o caixa não vê o estado da caixa")
        void oCaixaNaoVeOEstado() throws Exception {
            abrirComoDono();

            mvc.perform(como(get("/api/cash-session"), CAIXA))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("SEM_PERMISSAO"));
        }
    }

    // --------------------------------------------------------------- a janela

    @Nested
    @DisplayName("a janela")
    class AJanela {

        @Test
        @DisplayName("abre até à hora de fecho da loja")
        void abreAteAHoraDeFecho() throws Exception {
            abrirComoDono();

            OffsetDateTime expira = sessoes.findByFechadaEmIsNull().orElseThrow().getExpiraEm();

            assertThat(expira.atZoneSameInstant(Datas.FUSO_DO_NEGOCIO).toLocalTime())
                    .as("a hora de fecho vem de tenants.session_end_time")
                    .isEqualTo(LocalTime.of(18, 0));
        }

        @Test
        @DisplayName("não se abre uma segunda caixa por cima da primeira")
        void naoSeAbremDuas() throws Exception {
            abrirComoDono();

            mvc.perform(como(post("/api/cash-session"), DONO))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_JA_ABERTA"));
        }

        @Test
        @DisplayName("expirada, continua a ser a caixa do dia — para se poder esticar")
        void expiradaContinuaAEstarLa() throws Exception {
            abrirComoDono();
            darAHoraDeFecho();

            mvc.perform(como(get("/api/cash-session"), DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("expirada"));
        }

        @Test
        @DisplayName("o dono estica a caixa já expirada e o caixa volta a entrar")
        void esticarDepoisDeExpirar() throws Exception {
            abrirComoDono();
            darAHoraDeFecho();

            mvc.perform(como(post("/api/cash-session/extend"), DONO).param("horas", "2"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("aberta"));

            mvc.perform(como(get("/api/me"), CAIXA)).andExpect(status().isOk());
        }

        @Test
        @DisplayName("esticar uma caixa expirada conta a partir de agora")
        void esticarContaDeAgoraQuandoExpirou() throws Exception {
            abrirComoDono();
            darAHoraDeFecho();
            OffsetDateTime antes = OffsetDateTime.now();

            mvc.perform(como(post("/api/cash-session/extend"), DONO).param("horas", "3"))
                    .andExpect(status().isOk());

            OffsetDateTime expira = sessoes.findByFechadaEmIsNull().orElseThrow().getExpiraEm();
            // A hora que passou nao volta: conta de agora, nao das 18h.
            assertThat(expira).isAfter(antes.plusHours(2).plusMinutes(50));
        }

        @Test
        @DisplayName("esticar antes da hora acrescenta à hora prevista, não a agora")
        void esticarAntesDaHoraSomaAoPrevisto() throws Exception {
            abrirComoDono();
            OffsetDateTime previsto = sessoes.findByFechadaEmIsNull().orElseThrow().getExpiraEm();

            mvc.perform(como(post("/api/cash-session/extend"), DONO).param("horas", "2"))
                    .andExpect(status().isOk());

            OffsetDateTime expira = sessoes.findByFechadaEmIsNull().orElseThrow().getExpiraEm();
            assertThat(expira).isEqualTo(previsto.plusHours(2));
        }

        @Test
        @DisplayName("não se estica para além do razoável")
        void naoSeEsticaDemais() throws Exception {
            abrirComoDono();

            mvc.perform(como(post("/api/cash-session/extend"), DONO).param("horas", "200"))
                    .andExpect(status().isBadRequest());
        }
    }

    // ---------------------------------------------------------------- o fecho

    @Nested
    @DisplayName("o fecho à mão")
    class OFecho {

        @Test
        @DisplayName("o dono fecha a qualquer momento e o caixa sai")
        void oDonoFechaQuandoQuer() throws Exception {
            abrirComoDono();
            mvc.perform(como(get("/api/me"), CAIXA)).andExpect(status().isOk());

            mvc.perform(como(post("/api/cash-session/close"), DONO).param("nota", "Fim do dia"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("fechada"));

            mvc.perform(como(get("/api/me"), CAIXA))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_FECHADA"));
        }

        @Test
        @DisplayName("uma caixa fechada já não se estica: abre-se outra")
        void fechadaNaoSeEstica() throws Exception {
            abrirComoDono();
            mvc.perform(como(post("/api/cash-session/close"), DONO)).andExpect(status().isOk());

            mvc.perform(como(post("/api/cash-session/extend"), DONO).param("horas", "2"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("CAIXA_FECHADA"));
        }

        @Test
        @DisplayName("depois de fechar, abre-se uma nova")
        void depoisDeFecharAbreOutra() throws Exception {
            abrirComoDono();
            mvc.perform(como(post("/api/cash-session/close"), DONO)).andExpect(status().isOk());

            mvc.perform(como(post("/api/cash-session"), DONO))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("aberta"));
        }
    }

    // ---------------------------------------------------------------- auxilio

    private static MockHttpServletRequestBuilder como(MockHttpServletRequestBuilder pedido,
            UUID quem) {
        return pedido.header(HttpHeaders.AUTHORIZATION, "Bearer " + ChaveJwtDeTeste.token(quem));
    }

    private void abrirComoDono() throws Exception {
        mvc.perform(como(post("/api/cash-session"), DONO))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("aberta"));
    }

    /**
     * Faz passar a hora de fecho.
     *
     * <p>Poe a caixa como se tivesse sido aberta de manha e expirado ha uma
     * hora, que e literalmente o que as 18h fazem: nao ha nada agendado a
     * correr, a caixa so deixa de estar a frente do relogio.
     *
     * <p>A abertura vai para tras tambem, e nao por capricho: ha um
     * {@code check (expires_at > opened_at)} na base, e sem isso o teste
     * criava uma caixa que expirou antes de abrir -- uma coisa que a aplicacao
     * nunca faz. A restricao esta certa; era a simulacao que era falsa.
     */
    private void darAHoraDeFecho() {
        // A ordem destas tres linhas importa, e custou um teste a descobrir.
        //
        // O flush primeiro: a abertura da caixa pode estar ainda na sessao do
        // Hibernate e nao na base. Sem ele, o update de baixo -- que vai por
        // fora do Hibernate -- nao acertava em linha nenhuma.
        em.flush();

        jdbc.update("update cash_sessions"
                + "    set opened_at  = now() - interval '11 hours',"
                + "        expires_at = now() - interval '1 hour'"
                + "  where closed_at is null");

        // O clear depois: sem ele, as leituras seguintes vinham da sessao e a
        // caixa continuava a parecer aberta.
        em.clear();
    }
}
