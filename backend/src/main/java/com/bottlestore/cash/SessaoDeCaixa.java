package com.bottlestore.cash;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.TenantId;

/**
 * A janela em que a loja pode vender.
 *
 * <p>Nao e uma contagem de dinheiro: e uma autorizacao. O dono abre-a, e
 * enquanto estiver aberta o caixa e o gerente entram. Fora dela, nao entram --
 * o dono entra sempre.
 *
 * <p>A sessao fecha-se de duas maneiras, e sao diferentes:
 *
 * <ul>
 *   <li><b>Expira</b> a hora que a loja definiu. Nao ha nada agendado a
 *       fecha-la: {@link #expiraEm} e uma data, e a pergunta "esta aberta?" e
 *       uma comparacao. Uma sessao expirada continua a ser a sessao da loja,
 *       para o dono lhe poder esticar a janela -- que e o que ele faz as
 *       18h05.</li>
 *   <li><b>E fechada</b> pelo dono, a qualquer momento. Isso e um facto, com
 *       autor e hora, e nao se desfaz: para voltar a vender abre-se outra.</li>
 * </ul>
 */
@Entity
@Table(name = "cash_sessions")
@Getter
@Setter
@NoArgsConstructor
public class SessaoDeCaixa {

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    /** Quem abriu. E sempre o dono -- quem o garante e o servico. */
    @Column(name = "opened_by", nullable = false, updatable = false)
    private UUID abertaPor;

    @Column(name = "opened_at", nullable = false, updatable = false)
    private OffsetDateTime abertaEm;

    /** Quando deixa de valer por si. Empurrada para a frente ao esticar. */
    @Column(name = "expires_at", nullable = false)
    private OffsetDateTime expiraEm;

    @Column(name = "closed_by")
    private UUID fechadaPor;

    @Column(name = "closed_at")
    private OffsetDateTime fechadaEm;

    @Column(name = "note")
    private String nota;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    public SessaoDeCaixa(UUID abertaPor, OffsetDateTime abertaEm, OffsetDateTime expiraEm) {
        this.abertaPor = abertaPor;
        this.abertaEm = abertaEm;
        this.expiraEm = expiraEm;
    }

    /** Fechada a mao pelo dono. Nao se desfaz. */
    public boolean foiFechada() {
        return fechadaEm != null;
    }

    /** Passou a hora, mas ninguem a fechou: ainda pode ser esticada. */
    public boolean expirou(OffsetDateTime agora) {
        return !foiFechada() && !agora.isBefore(expiraEm);
    }

    /** A pergunta que o balcao faz. */
    public boolean estaAberta(OffsetDateTime agora) {
        return !foiFechada() && agora.isBefore(expiraEm);
    }

    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = OffsetDateTime.now();
        }
    }
}
