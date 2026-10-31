package com.bottlestore.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Uma loja.
 *
 * <p>E a raiz de tudo o resto: cada produto, venda e movimento pertence a uma.
 * Sem esta tabela, "a loja" era uma coisa implicita -- era a base de dados
 * inteira -- e nao havia como ter duas.
 *
 * <p>Esta entidade nao leva {@code @TenantId}: ela e a loja, nao pertence a
 * uma. Quem a le fora do dono da propria loja nao a devia ver, e isso e
 * garantido pelo RLS e por nao haver endpoint que a liste.
 */
@Entity
@Table(name = "tenants")
@Getter
@Setter
@NoArgsConstructor
public class Tenant {

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "name", nullable = false)
    private String nome;

    /** {@code active}, {@code trial} ou {@code suspended}. */
    @Column(name = "status", nullable = false)
    private String estado = "active";

    @Column(name = "plan", nullable = false)
    private String plano = "free";

    /**
     * A que hora a caixa da loja se fecha por si, em minutos depois da
     * meia-noite, na hora de Maputo.
     *
     * <p>Vive aqui e nao no codigo porque a hora de fecho e uma decisao do dono
     * da loja, nao um detalhe de implementacao: a primeira loja que venda ate
     * as 22h nao devia obrigar a mexer no codigo de ninguem.
     *
     * <p>Em minutos e nao num {@code LocalTime} porque o projeto corre com
     * {@code hibernate.jdbc.time_zone: UTC}: o Hibernate aplicava esse fuso a
     * uma coluna {@code time}, e as 18:00 chegavam aqui como 20:00. Um inteiro
     * nao tem fuso para ninguem lhe aplicar.
     */
    @Column(name = "session_end_minute", nullable = false)
    private int minutoDeFecho = 18 * 60;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime atualizadoEm;

    public Tenant(String nome) {
        this.nome = nome;
    }

    /** A hora de fecho, como hora. */
    public java.time.LocalTime getHoraDeFecho() {
        return java.time.LocalTime.MIDNIGHT.plusMinutes(minutoDeFecho);
    }

    /** Uma loja suspensa continua a existir, mas ninguem entra nela. */
    public boolean estaAtiva() {
        return "active".equals(estado) || "trial".equals(estado);
    }

    @PrePersist
    void aoGravar() {
        OffsetDateTime agora = OffsetDateTime.now();
        if (criadoEm == null) {
            criadoEm = agora;
        }
        atualizadoEm = agora;
    }

    @PreUpdate
    void aoAtualizar() {
        atualizadoEm = OffsetDateTime.now();
    }
}
