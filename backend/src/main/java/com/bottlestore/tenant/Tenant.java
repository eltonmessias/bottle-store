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

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime atualizadoEm;

    public Tenant(String nome) {
        this.nome = nome;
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
