package com.bottlestore.auth;

import com.bottlestore.tenant.Tenant;
import com.bottlestore.tenant.TenantRepository;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Da password ao primeiro dono, quando ainda nao ha ninguem que entre.
 *
 * <p>Sem isto, a loja ficava fechada de fora no momento em que a autenticacao
 * passou a ser nossa: os perfis que vinham do Supabase nao tem password, e sem
 * password ninguem entra -- nem para criar a primeira.
 *
 * <p>Corre no arranque, faz o que tem a fazer uma vez, e cala-se para sempre:
 * basta UM perfil com password para isto nunca mais tocar em nada. Nao e uma
 * porta das traseiras, e uma chave que so existe enquanto a casa estiver vazia.
 *
 * <p>O email e a password vem do ambiente, nao do codigo. Depois de entrar uma
 * vez, apaga-se as duas linhas do {@code .env}: ficam no disco em claro e ja
 * nao fazem falta.
 */
@Component
public class PrimeiroDono implements ApplicationRunner {

    /** Abaixo disto nao vale a pena ter password. */
    private static final int MINIMO_DA_PASSWORD = 10;

    private static final Logger log = LoggerFactory.getLogger(PrimeiroDono.class);

    private final PerfilRepository perfis;
    private final TenantRepository lojas;
    private final PasswordEncoder encriptador;
    private final String email;
    private final String password;

    public PrimeiroDono(PerfilRepository perfis, TenantRepository lojas,
            PasswordEncoder encriptador,
            @Value("${app.auth.dono.email:}") String email,
            @Value("${app.auth.dono.password:}") String password) {
        this.perfis = perfis;
        this.lojas = lojas;
        this.encriptador = encriptador;
        this.email = email;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments argumentos) {
        if (perfis.existsByPasswordHashNotNull()) {
            return;
        }

        if (email.isBlank() || password.isBlank()) {
            log.warn("Ninguém tem password nesta base, e por isso ninguém consegue entrar. "
                    + "Defina AUTH_DONO_EMAIL e AUTH_DONO_SENHA no .env e arranque outra vez.");
            return;
        }
        if (password.length() < MINIMO_DA_PASSWORD) {
            log.error("AUTH_DONO_SENHA tem menos de {} caracteres. Não foi usada.",
                    MINIMO_DA_PASSWORD);
            return;
        }

        Perfil dono = donoExistente().orElseGet(this::donoNovo);
        dono.setEmail(email.trim());
        dono.setPasswordHash(encriptador.encode(password));
        perfis.save(dono);

        log.warn("Password definida para {} ({}). "
                + "Entre uma vez e apague AUTH_DONO_EMAIL e AUTH_DONO_SENHA do .env.",
                dono.getNome(), dono.getEmail());
    }

    /**
     * O dono que ja ca estava, se houver.
     *
     * <p>Preferivel a criar outro: e a ele que as vendas e os movimentos
     * existentes apontam, pelo {@code created_by}.
     */
    private java.util.Optional<Perfil> donoExistente() {
        return perfis.findAll().stream()
                .filter(perfil -> perfil.getPapel() == PapelUtilizador.DONO && perfil.isAtivo())
                .findFirst();
    }

    /** Loja acabada de instalar, sem ninguem: nasce o dono com ela. */
    private Perfil donoNovo() {
        Tenant loja = umaLojaQualquer();
        log.info("Nenhum dono na base: a criar um na loja {}.", loja.getNome());
        return new Perfil(UUID.randomUUID(), loja.getId(), "Dono", PapelUtilizador.DONO);
    }

    private Tenant umaLojaQualquer() {
        List<Tenant> existentes = lojas.findAll();
        if (!existentes.isEmpty()) {
            return existentes.get(0);
        }
        Tenant loja = lojas.save(new Tenant("A minha loja"));
        lojas.criarContador(loja.getId());
        return loja;
    }
}
