package com.bottlestore.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.TesteIntegracaoBase;
import com.bottlestore.suporte.ChaveJwtDeTeste;
import com.bottlestore.tenant.TenantRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/**
 * Entrar na loja sem depender de ninguem.
 *
 * <p>A loja passou a autenticar-se a si mesma: o email e a password vivem na
 * tabela {@code users} e o token e assinado por nos. Isto cobre o que isso
 * trouxe de novo -- e, sobretudo, as duas coisas que o Supabase fazia por nos e
 * que agora sao nossas: **nao dizer quais os emails que existem** e **travar
 * quem tenta passwords a eito**.
 *
 * <p>Cada teste usa um email proprio, de proposito: o travao de tentativas e um
 * unico objecto para toda a aplicacao, e emails partilhados fariam um teste
 * fechar a porta ao seguinte.
 */
@AutoConfigureMockMvc
@Transactional
@DisplayName("Autenticação local")
class AutenticacaoApiTest extends TesteIntegracaoBase {

    private static final String PASSWORD = "umaPasswordLonga";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private PerfilRepository perfis;

    @Autowired
    private TenantRepository lojas;

    @Autowired
    private PasswordEncoder encriptador;

    private UUID dono;

    @BeforeEach
    void umDonoComPassword() {
        dono = criar("dono@loja.test", "Dona Maria", PapelUtilizador.DONO);
    }

    // ------------------------------------------------------------------ entrar

    @Nested
    @DisplayName("entrar")
    class Entrar {

        @Test
        @DisplayName("email e password certos dão um token que funciona")
        void entraEOTokenServe() throws Exception {
            String token = json.readTree(entrar("dono@loja.test", PASSWORD)
                            .andExpect(status().isOk())
                            .andExpect(jsonPath("$.perfil.nome").value("Dona Maria"))
                            .andExpect(jsonPath("$.perfil.papel").value("dono"))
                            .andExpect(jsonPath("$.expiraEm").isNotEmpty())
                            .andReturn().getResponse().getContentAsString())
                    .get("token").asText();

            // O token que a entrada deu abre a porta de verdade.
            mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.nome").value("Dona Maria"));
        }

        @Test
        @DisplayName("password errada é recusada")
        void passwordErrada() throws Exception {
            entrar("dono@loja.test", "outraPasswordQualquer")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));
        }

        @Test
        @DisplayName("um email que não existe dá exatamente a mesma resposta")
        void emailDesconhecidoDaAMesmaResposta() throws Exception {
            String comPasswordErrada = corpoDoErro(
                    entrar("dono@loja.test", "outraPasswordQualquer"));
            String comEmailQueNaoExiste = corpoDoErro(
                    entrar("ninguem@loja.test", PASSWORD));

            // Esta é a regra que importa: respostas diferentes entregavam a
            // quem tenta a lista de quem trabalha na loja, uma de cada vez.
            assertThat(comEmailQueNaoExiste).isEqualTo(comPasswordErrada);
        }

        @Test
        @DisplayName("quem perdeu o acesso não entra, mesmo com a password certa")
        void acessoRetiradoNaoEntra() throws Exception {
            UUID caixa = criar("ana@loja.test", "Ana", PapelUtilizador.CAIXA);
            perfis.findById(caixa).orElseThrow().setAtivo(false);
            perfis.flush();

            entrar("ana@loja.test", PASSWORD)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("ACESSO_RETIRADO"));
        }

        @Test
        @DisplayName("ninguém entra numa loja suspensa")
        void lojaSuspensaNaoDeixaEntrar() throws Exception {
            lojas.findById(LOJA_DE_TESTE).orElseThrow().setEstado("suspended");
            lojas.flush();

            entrar("dono@loja.test", PASSWORD)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("LOJA_SUSPENSA"));
        }

        @Test
        @DisplayName("um perfil vindo do Supabase, sem password, não entra por aqui")
        void semPasswordNaoEntra() throws Exception {
            perfis.saveAndFlush(new Perfil(
                    UUID.randomUUID(), LOJA_DE_TESTE, "Antigo", PapelUtilizador.CAIXA));

            entrar("", PASSWORD).andExpect(status().isBadRequest());
        }
    }

    // ------------------------------------------------------------------ travão

    @Nested
    @DisplayName("travão de tentativas")
    class Travao {

        @Test
        @DisplayName("depois de cinco falhas, a porta fecha por uns minutos")
        void fechaDepoisDeCincoFalhas() throws Exception {
            criar("alvo@loja.test", "Alvo", PapelUtilizador.CAIXA);

            for (int tentativa = 1; tentativa <= 5; tentativa++) {
                entrar("alvo@loja.test", "palpite" + tentativa)
                        .andExpect(status().isUnauthorized());
            }

            // Sem isto, uma password de dez caracteres cai em horas.
            entrar("alvo@loja.test", "palpite6")
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("DEMASIADAS_TENTATIVAS"));

            // E fecha mesmo a quem sabe a password: é o ponto.
            entrar("alvo@loja.test", PASSWORD)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("DEMASIADAS_TENTATIVAS"));
        }

        @Test
        @DisplayName("uma entrada certa limpa as falhas anteriores")
        void entrarCertoLimpaOHistorico() throws Exception {
            criar("limpa@loja.test", "Limpa", PapelUtilizador.CAIXA);

            entrar("limpa@loja.test", "errada").andExpect(status().isUnauthorized());
            entrar("limpa@loja.test", "errada").andExpect(status().isUnauthorized());
            entrar("limpa@loja.test", PASSWORD).andExpect(status().isOk());

            // As duas falhas de antes não contam para o castigo.
            for (int tentativa = 1; tentativa <= 4; tentativa++) {
                entrar("limpa@loja.test", "errada").andExpect(status().isUnauthorized());
            }
        }
    }

    // --------------------------------------------------------------- passwords

    @Nested
    @DisplayName("passwords")
    class Passwords {

        @Test
        @DisplayName("mudo a minha, e a antiga deixa de servir")
        void mudarAPropria() throws Exception {
            mvc.perform(como(put("/api/me/password"), dono)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"passwordAtual": "%s", "novaPassword": "aNovaEMaisLonga"}
                                    """.formatted(PASSWORD)))
                    .andExpect(status().isNoContent());

            entrar("dono@loja.test", PASSWORD).andExpect(status().isUnauthorized());
            entrar("dono@loja.test", "aNovaEMaisLonga").andExpect(status().isOk());
        }

        @Test
        @DisplayName("não mudo a minha sem dar a antiga certa")
        void mudarSemAAntigaERecusado() throws Exception {
            mvc.perform(como(put("/api/me/password"), dono)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"passwordAtual": "naoEEsta", "novaPassword": "aNovaEMaisLonga"}
                                    """))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));

            entrar("dono@loja.test", PASSWORD).andExpect(status().isOk());
        }

        @Test
        @DisplayName("uma password curta não passa")
        void passwordCurtaNaoPassa() throws Exception {
            mvc.perform(como(put("/api/me/password"), dono)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"passwordAtual": "%s", "novaPassword": "curta"}
                                    """.formatted(PASSWORD)))
                    .andExpect(status().isBadRequest());
        }

        @Test
        @DisplayName("o dono repõe a de quem a esqueceu — é o que substitui o email")
        void oDonoRepoe() throws Exception {
            UUID caixa = criar("esqueceu@loja.test", "Esquecido", PapelUtilizador.CAIXA);

            mvc.perform(como(put("/api/profiles/" + caixa + "/password"), dono)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"novaPassword": "aQueODonoDisse"}
                                    """))
                    .andExpect(status().isNoContent());

            entrar("esqueceu@loja.test", "aQueODonoDisse").andExpect(status().isOk());
        }

        @Test
        @DisplayName("o caixa não repõe a password de ninguém")
        void oCaixaNaoRepoe() throws Exception {
            UUID caixa = criar("caixa@loja.test", "Caixa", PapelUtilizador.CAIXA);

            mvc.perform(como(put("/api/profiles/" + dono + "/password"), caixa)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"novaPassword": "euQueroSerDono"}
                                    """))
                    .andExpect(status().isForbidden());
        }
    }

    // ------------------------------------------------------------------ tokens

    @Nested
    @DisplayName("tokens")
    class Tokens {

        @Test
        @DisplayName("um token assinado com outra chave não serve")
        void tokenDeOutraChave() throws Exception {
            mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION,
                            "Bearer " + ChaveJwtDeTeste.tokenDeOutroProjeto(dono)))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("um token expirado não serve")
        void tokenExpirado() throws Exception {
            mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION,
                            "Bearer " + ChaveJwtDeTeste.tokenExpirado(dono)))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @DisplayName("a porta da entrada é a única aberta sem token")
        void soAEntradaEAberta() throws Exception {
            entrar("dono@loja.test", PASSWORD).andExpect(status().isOk());

            mvc.perform(get("/api/products")).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
        }
    }

    // ---------------------------------------------------------------- auxílio

    private UUID criar(String email, String nome, PapelUtilizador papel) {
        Perfil perfil = new Perfil(UUID.randomUUID(), LOJA_DE_TESTE, nome, papel);
        perfil.setEmail(email);
        perfil.setPasswordHash(encriptador.encode(PASSWORD));
        return perfis.saveAndFlush(perfil).getId();
    }

    private org.springframework.test.web.servlet.ResultActions entrar(
            String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email": "%s", "password": "%s"}
                        """.formatted(email, password)));
    }

    private String corpoDoErro(org.springframework.test.web.servlet.ResultActions resultado)
            throws Exception {
        return resultado.andReturn().getResponse().getContentAsString();
    }

    private static MockHttpServletRequestBuilder como(MockHttpServletRequestBuilder pedido,
            UUID quem) {
        return pedido.header(HttpHeaders.AUTHORIZATION, "Bearer " + ChaveJwtDeTeste.token(quem));
    }
}
