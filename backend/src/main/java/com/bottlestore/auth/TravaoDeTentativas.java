package com.bottlestore.auth;

import com.bottlestore.common.RegraNegocioException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Trava quem tenta passwords a eito.
 *
 * <p>Isto e a peca que o Supabase dava de graca e que passa a ser nossa. Sem
 * ela, uma password de dez caracteres cai em horas: nada impede dez mil
 * tentativas por minuto contra o mesmo email.
 *
 * <p>Conta as falhas por email e fecha a porta a esse email durante uns
 * minutos. Em memoria, de proposito: a aplicacao corre numa instancia so, e uma
 * tabela na base por cada tentativa falhada seria escrever muito para guardar
 * algo que nao precisa de sobreviver a um reinicio -- um reinicio ja limpa a
 * paciencia de quem estava a tentar.
 *
 * <p>O que isto NAO trava: quem espalhe tentativas por muitos emails
 * diferentes. Para tres pessoas numa loja isso nao da acesso a ninguem, e o
 * mapa esta limitado para que tentar nao consuma a memoria da maquina.
 */
@Component
public class TravaoDeTentativas {

    /** Falhas seguidas antes de a porta fechar. */
    private static final int FALHAS_TOLERADAS = 5;

    /** Quanto tempo fica fechada depois disso. */
    private static final Duration ESPERA = Duration.ofMinutes(15);

    /**
     * Teto de emails vigiados ao mesmo tempo.
     *
     * <p>Sem teto, tentar com um milhao de emails diferentes enchia a memoria
     * -- a defesa passava a ser a maneira de derrubar a loja. Cheio, para de
     * aceitar novos em vez de crescer.
     */
    private static final int MAXIMO_VIGIADO = 10_000;

    private static final Logger log = LoggerFactory.getLogger(TravaoDeTentativas.class);

    private final Map<String, Tentativas> porEmail = new ConcurrentHashMap<>();

    /**
     * @throws RegraNegocioException se este email esta de castigo
     */
    public void exigirQuePodeTentar(String email) {
        Tentativas tentativas = porEmail.get(chave(email));
        if (tentativas == null) {
            return;
        }
        Instant fechadaAte = tentativas.fechadaAte();
        if (fechadaAte != null && Instant.now().isBefore(fechadaAte)) {
            long minutos = Math.max(1, Duration.between(Instant.now(), fechadaAte).toMinutes());
            throw new RegraNegocioException("DEMASIADAS_TENTATIVAS",
                    "Demasiadas tentativas. Tente outra vez dentro de %d minuto(s)."
                            .formatted(minutos));
        }
    }

    /** Uma entrada certa limpa o historico deste email. */
    public void correu(String email) {
        porEmail.remove(chave(email));
    }

    public void falhou(String email) {
        String chave = chave(email);
        if (!porEmail.containsKey(chave) && porEmail.size() >= MAXIMO_VIGIADO) {
            log.warn("Travão de tentativas cheio ({} emails); não vigia mais por agora.",
                    MAXIMO_VIGIADO);
            return;
        }

        Tentativas tentativas = porEmail.computeIfAbsent(chave, qualquer -> new Tentativas());
        int falhas = tentativas.contador().incrementAndGet();
        if (falhas >= FALHAS_TOLERADAS) {
            tentativas.fechar(Instant.now().plus(ESPERA));
            log.warn("Entrada fechada para {} após {} tentativas falhadas.", chave, falhas);
        }
    }

    /** Em minusculas: o email nao distingue maiusculas, e o castigo tambem nao. */
    private static String chave(String email) {
        return email == null ? "" : email.trim().toLowerCase(java.util.Locale.ROOT);
    }

    /** As falhas de um email, e ate quando esta fechado. */
    private static final class Tentativas {

        private final AtomicInteger contador = new AtomicInteger();
        private volatile Instant fechadaAte;

        AtomicInteger contador() {
            return contador;
        }

        Instant fechadaAte() {
            return fechadaAte;
        }

        void fechar(Instant ate) {
            this.fechadaAte = ate;
            this.contador.set(0);
        }
    }
}
