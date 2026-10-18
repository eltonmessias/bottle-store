package com.bottlestore.customer;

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
import org.hibernate.annotations.BatchSize;

/**
 * Quem compra na loja.
 *
 * <p>Nunca se apaga, pela mesma razao do produto e do perfil: a venda que
 * ficou em seu nome tem de continuar a apontar para alguem. Desativa-se.
 */
@Entity
@Table(name = "customers")
@BatchSize(size = 64)
@Getter
@Setter
@NoArgsConstructor
public class Cliente {

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "nome", nullable = false)
    private String nome;

    @Column(name = "telefone")
    private String telefone;

    @Column(name = "nota")
    private String nota;

    @Column(name = "ativo", nullable = false)
    private boolean ativo = true;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    public Cliente(String nome, String telefone, String nota) {
        this.nome = nome;
        this.telefone = telefone;
        this.nota = nota;
    }

    /** Sem isto, o cliente acabado de gravar vinha sem data para o ecra. */
    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = OffsetDateTime.now();
        }
    }
}
