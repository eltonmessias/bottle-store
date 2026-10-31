package com.bottlestore.tenant;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TenantRepository extends JpaRepository<Tenant, UUID> {

    /**
     * O proximo numero de venda da loja, com a linha do contador bloqueada.
     *
     * <p>O {@code for update} e o que faz isto funcionar: duas vendas ao mesmo
     * tempo, em dois telemoveis, nao levam o mesmo numero -- a segunda espera
     * pela primeira. Um {@code max(number) + 1} parecia equivalente e nao e:
     * duas transacoes liam o mesmo maximo e gravavam o mesmo numero.
     *
     * <p>Tem de ser seguido de {@link #avancarNumeroDeVenda} na mesma
     * transacao. Se a transacao cair pelo meio, o numero nao e consumido;
     * se cair depois, fica um buraco na numeracao. O buraco e o lado certo
     * para falhar -- ve-se e explica-se; dois numeros iguais nao se desfazem.
     */
    @Query(value = """
            select next_sale_number from tenant_counters
             where tenant_id = :tenantId
               for update
            """, nativeQuery = true)
    Long proximoNumeroDeVenda(@Param("tenantId") UUID tenantId);

    @Modifying
    @Query(value = """
            update tenant_counters
               set next_sale_number = next_sale_number + 1
             where tenant_id = :tenantId
            """, nativeQuery = true)
    void avancarNumeroDeVenda(@Param("tenantId") UUID tenantId);

    /** Cria a linha do contador de uma loja nova. */
    @Modifying
    @Query(value = """
            insert into tenant_counters (tenant_id, next_sale_number)
            values (:tenantId, 1)
            on conflict (tenant_id) do nothing
            """, nativeQuery = true)
    void criarContador(@Param("tenantId") UUID tenantId);
}
