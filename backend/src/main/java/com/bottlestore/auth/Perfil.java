package com.bottlestore.auth;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Converter;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.domain.Persistable;

/**
 * Perfil do utilizador, ligado ao utilizador do Supabase Auth.
 *
 * <p>O {@code id} e o mesmo do {@code auth.users.id} do Supabase — vem no
 * {@code sub} do token, por isso nunca e gerado aqui.
 */
@Entity
@Table(name = "profiles")
@Getter
@Setter
@NoArgsConstructor
public class Perfil implements Persistable<UUID> {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "nome", nullable = false)
    private String nome;

    @Column(name = "papel", nullable = false)
    private PapelUtilizador papel = PapelUtilizador.CAIXA;

    @Column(name = "ativo", nullable = false)
    private boolean ativo = true;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @Transient
    private boolean novo = true;

    public Perfil(UUID id, String nome, PapelUtilizador papel) {
        this.id = id;
        this.nome = nome;
        this.papel = papel;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public void setAtivo(boolean ativo) {
        this.ativo = ativo;
    }

    public boolean eDono() {
        return papel == PapelUtilizador.DONO;
    }

    @Override
    public boolean isNew() {
        return novo;
    }

    @PostLoad
    @PostPersist
    void marcarComoGravado() {
        this.novo = false;
    }

    /** Guarda o papel em minusculas, como o {@code check} da migracao exige. */
    @Converter(autoApply = true)
    public static class PapelConversor implements AttributeConverter<PapelUtilizador, String> {

        @Override
        public String convertToDatabaseColumn(PapelUtilizador papel) {
            return papel == null ? null : papel.getValorBd();
        }

        @Override
        public PapelUtilizador convertToEntityAttribute(String valor) {
            return valor == null ? null : PapelUtilizador.de(valor);
        }
    }

    /**
     * Preenchido ao gravar. A coluna tem default na base de dados, mas quem
     * insere e a aplicacao: sem isto, a entidade acabada de gravar ficava sem
     * data e a resposta saia sem ela.
     */
    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = java.time.OffsetDateTime.now();
        }
    }
}
