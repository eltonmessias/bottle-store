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
import org.hibernate.annotations.UpdateTimestamp;
import org.springframework.data.domain.Persistable;

/**
 * Perfil do utilizador, ligado ao utilizador do Supabase Auth.
 *
 * <p>O {@code id} e o mesmo do {@code auth.users.id} do Supabase — vem no
 * {@code sub} do token, por isso nunca e gerado aqui.
 *
 * <p>Esta e a unica entidade que NAO leva {@code @TenantId}, e a razao e uma
 * pescadinha de rabo na boca: a loja de um pedido descobre-se lendo esta
 * tabela, por isso a consulta que a le nao pode ja estar filtrada por loja.
 * O {@code tenantId} aqui e uma coluna normal, e quem a usa tem de a filtrar
 * a mao — e por isso que {@link PerfilRepository} nao tem um {@code findAll}
 * sem loja.
 */
@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class Perfil implements Persistable<UUID> {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    /** A loja desta pessoa. Uma pessoa pertence a uma loja e so a uma. */
    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    /**
     * O {@code sub} do token do Supabase.
     *
     * <p>Hoje e igual ao {@code id}, porque era assim que a tabela nascera.
     * Fica como coluna propria para que a autenticacao local possa criar
     * utilizadores sem identidade externa (e com {@code passwordHash} em vez
     * dela) sem mexer nas chaves estrangeiras de quem registou cada venda.
     */
    @Column(name = "auth_id")
    private UUID authId;

    /**
     * O email, que passa a ser o login quando a autenticacao for local.
     *
     * <p>Nulavel enquanto e o Supabase a guardar o email do seu lado. E unico
     * em TODAS as lojas, nao dentro de uma: quem escreve o email no ecra de
     * entrada ainda nao disse a que loja pertence.
     */
    @Column(name = "email")
    private String email;

    /**
     * A password, em BCrypt. Nunca em claro, nem aqui nem em lado nenhum.
     *
     * <p>Nulavel porque os perfis que vieram do Supabase nasceram sem ela -- e
     * e o {@link PrimeiroDono} que resolve isso no primeiro arranque. Quem nao
     * tem password nao entra.
     */
    @Column(name = "password_hash")
    private String passwordHash;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime atualizadoEm;

    @Column(name = "name", nullable = false)
    private String nome;

    @Column(name = "role", nullable = false)
    private PapelUtilizador papel = PapelUtilizador.CAIXA;

    @Column(name = "active", nullable = false)
    private boolean ativo = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @Transient
    private boolean novo = true;

    public Perfil(UUID id, UUID tenantId, String nome, PapelUtilizador papel) {
        this.id = id;
        this.tenantId = tenantId;
        this.authId = id;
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
