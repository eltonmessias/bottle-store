package com.bottlestore.tenant;

import java.util.UUID;
import org.hibernate.cfg.AvailableSettings;
import org.hibernate.context.spi.CurrentTenantIdentifierResolver;
import org.springframework.boot.autoconfigure.orm.jpa.HibernatePropertiesCustomizer;
import org.springframework.stereotype.Component;

/**
 * Diz ao Hibernate a que loja pertence o pedido em curso.
 *
 * <p>E isto que faz o {@code @TenantId} funcionar: com ele, o Hibernate mete
 * {@code tenant_id = ?} em cada consulta e preenche a coluna em cada insercao,
 * sem que nenhum servico se tenha de lembrar. Esquecer um {@code where} passa
 * a ser impossivel nas consultas que passam por aqui.
 *
 * <p>O que NAO passa por aqui: as consultas nativas (SQL escrito a mao, nos
 * relatorios e no stock). Essas levam o {@code tenant_id} a mao, e e por isso
 * que o {@link ContextoDoTenant#exigir()} existe.
 */
@Component
public class ResolvedorDeTenant
        implements CurrentTenantIdentifierResolver<UUID>, HibernatePropertiesCustomizer {

    @Override
    public UUID resolveCurrentTenantIdentifier() {
        // Nunca nulo: o Hibernate rebenta com nulo. Fora de um pedido
        // autenticado devolve a loja nenhuma, que nao tem linhas.
        return ContextoDoTenant.atualOuNenhum();
    }

    /**
     * Com {@code false}, o Hibernate nao se queixa de uma sessao aberta antes
     * de a loja ser conhecida -- o que acontece no arranque e nos testes.
     */
    @Override
    public boolean validateExistingCurrentSessions() {
        return false;
    }

    @Override
    public void customize(java.util.Map<String, Object> propriedades) {
        propriedades.put(AvailableSettings.MULTI_TENANT_IDENTIFIER_RESOLVER, this);
    }
}
