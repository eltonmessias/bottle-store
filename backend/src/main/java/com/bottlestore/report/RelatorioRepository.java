package com.bottlestore.report;

import com.bottlestore.sale.Venda;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * Consultas agregadas dos relatorios.
 *
 * <p>Tudo em SQL: sao somas sobre muitas linhas e nao faz sentido trazer as
 * entidades para memoria. Regras que todas as consultas respeitam:
 * <ul>
 *   <li>so contam vendas no estado {@code completed} — as canceladas nao
 *       entram;</li>
 *   <li>os precos vem de {@code sale_items}, que guarda a copia do momento da
 *       venda, por isso um relatorio de ontem nao muda se os precos mudarem;</li>
 *   <li>o lucro de cada linha e arredondado a 2 casas antes de somar, para dar
 *       exatamente o mesmo valor que o recibo mostrou;</li>
 *   <li>as datas sao as do negocio ({@code sold_at}, {@code received_at}), nao
 *       as de gravacao: uma venda feita offline no sabado conta no sabado,
 *       mesmo que so chegue a base na segunda.</li>
 * </ul>
 *
 * <p>Sendo tudo SQL nativo, o {@code tenant_id} vai a mao em cada consulta. O
 * {@code @TenantId} do Hibernate nao alcanca o que esta escrito assim, e aqui
 * um filtro em falta nao daria erro -- dava os numeros de outra loja
 * misturados com os desta. E por isso que cada tabela de fora leva o seu.
 */
public interface RelatorioRepository extends Repository<Venda, UUID> {

    /**
     * Receita e lucro por dia, pelo dia em que o dinheiro entrou.
     *
     * <p>O lucro e calculado por venda (soma das linhas menos o desconto da
     * venda) antes de somar por dia — o desconto e da venda, nao da linha, e
     * somar os itens e o desconto em separado contaria o desconto a mais
     * quando uma venda tem varias linhas.
     *
     * <p>A venda fiada nao conta no dia em que se vendeu: conta a medida que
     * o cliente paga, e no dia em que pagou. Um pagamento parcial conta a
     * parte proporcional -- metade paga, metade da receita e metade do
     * lucro. E o que faz a caixa bater certo com o relatorio, e e por isso
     * que a mercadoria pode sair num mes e o lucro aparecer noutro.
     */
    @Query(value = """
            select por_venda.dia              as dia,
                   count(*)                   as vendas,
                   coalesce(sum(por_venda.total), 0)    as receita,
                   coalesce(sum(por_venda.desconto), 0) as desconto,
                   coalesce(sum(por_venda.lucro), 0)    as lucro
            from (
                -- Vendas pagas na altura: contam no dia em que se venderam.
                select (v.sold_at at time zone :fuso)::date as dia,
                       v.id,
                       v.total,
                       v.discount as desconto,
                       coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                           - v.discount as lucro
                from sales v
                left join sale_items i on i.sale_id = v.id
                where v.tenant_id = :tenantId
                  and v.status = 'completed'
                  and v.payment_method <> 'credit'
                  and v.sold_at >= :de
                  and v.sold_at < :ate
                group by dia, v.id, v.total, v.discount

                union all

                -- Fiado: conta no dia em que o cliente pagou, e so a parte que
                -- pagou. A proporcao e sobre o total da venda.
                select (r.received_at at time zone :fuso)::date as dia,
                       r.id,
                       r.amount as total,
                       round(v.discount * (r.amount / nullif(v.total, 0)), 2) as desconto,
                       round(
                           (coalesce(linhas.lucro, 0) - v.discount)
                               * (r.amount / nullif(v.total, 0)), 2) as lucro
                from credit_payments r
                join sales v on v.id = r.sale_id
                left join (
                    select i.sale_id,
                           sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)) as lucro
                    from sale_items i
                    where i.tenant_id = :tenantId
                    group by i.sale_id
                ) linhas on linhas.sale_id = v.id
                where r.tenant_id = :tenantId
                  and v.status = 'completed'
                  and r.received_at >= :de
                  and r.received_at < :ate
            ) por_venda
            group by por_venda.dia
            order by por_venda.dia
            """, nativeQuery = true)
    List<LinhaDoDia> porDia(
            @Param("tenantId") UUID tenantId,
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("fuso") String fuso);

    /**
     * Dinheiro que entrou, por forma de pagamento.
     *
     * <p>Conta o que entrou mesmo: as vendas pagas na altura e os
     * recebimentos de fiado, pela forma com que o cliente pagou. A venda
     * fiada por saldar nao aparece aqui -- esse dinheiro ainda nao entrou.
     */
    @Query(value = """
            select entradas.payment_method as formaPagamento,
                   count(*)                as vendas,
                   coalesce(sum(entradas.valor), 0) as receita
            from (
                select v.payment_method, v.total as valor
                from sales v
                where v.tenant_id = :tenantId
                  and v.status = 'completed'
                  and v.payment_method <> 'credit'
                  and v.sold_at >= :de
                  and v.sold_at < :ate

                union all

                select r.payment_method, r.amount
                from credit_payments r
                join sales v on v.id = r.sale_id
                where r.tenant_id = :tenantId
                  and v.status = 'completed'
                  and r.received_at >= :de
                  and r.received_at < :ate
            ) entradas
            group by entradas.payment_method
            order by receita desc
            """, nativeQuery = true)
    List<LinhaDeFormaPagamento> porFormaDePagamento(
            @Param("tenantId") UUID tenantId,
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate);

    /**
     * Produtos mais vendidos, ordenados pela quantidade em unidades base — e a
     * unica medida comparavel entre quem vende a caixa e quem vende a unidade.
     *
     * <p>A receita aqui e a soma das linhas: o desconto da venda nao e
     * distribuido pelos produtos, porque nao ha forma justa de o repartir.
     */
    @Query(value = """
            select p.id         as produtoId,
                   p.name       as nome,
                   p.base_unit  as unidadeBase,
                   coalesce(sum(i.quantity * i.factor), 0) as unidadesBase,
                   coalesce(sum(i.line_total), 0) as receita,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                       as lucro,
                   count(distinct v.id) as vendas
            from sale_items i
            join sales v    on v.id = i.sale_id
            join products p on p.id = i.product_id
            where i.tenant_id = :tenantId
              and v.status = 'completed'
              and v.sold_at >= :de
              and v.sold_at < :ate
            group by p.id, p.name, p.base_unit
            order by unidadesBase desc, receita desc
            limit :limite
            """, nativeQuery = true)
    List<LinhaDeProdutoVendido> maisVendidos(
            @Param("tenantId") UUID tenantId,
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("limite") int limite);

    /**
     * Valor do stock por produto.
     *
     * <p>O custo por unidade base vem do nivel de maior {@code factor} — e por
     * ai que a mercadoria entra (compra-se a caixa). O valor de venda vem do
     * nivel de menor {@code factor}, que e como se vende ao balcao.
     */
    @Query(value = """
            select p.id            as produtoId,
                   p.name          as nome,
                   p.base_unit     as unidadeBase,
                   s.quantity      as stock,
                   coalesce(c.custo_unitario, 0) as custoUnitario,
                   coalesce(c.venda_unitaria, 0) as vendaUnitaria,
                   round(s.quantity * coalesce(c.custo_unitario, 0), 2) as valorDeCusto,
                   round(s.quantity * coalesce(c.venda_unitaria, 0), 2) as valorDeVenda
            from products p
            join current_stock s on s.product_id = p.id
            left join (
                select su.product_id,
                       (array_agg(su.cost_price order by su.factor desc))[1]
                           / (array_agg(su.factor order by su.factor desc))[1]
                           as custo_unitario,
                       (array_agg(su.sale_price order by su.factor asc))[1]
                           / (array_agg(su.factor order by su.factor asc))[1]
                           as venda_unitaria
                from sale_units su
                where su.tenant_id = :tenantId
                group by su.product_id
            ) c on c.product_id = p.id
            where p.tenant_id = :tenantId
              and (:apenasAtivos = false or p.active = true)
            order by valorDeCusto desc, p.name
            """,
            countQuery = """
                    select count(*) from products p
                    join current_stock s on s.product_id = p.id
                    where p.tenant_id = :tenantId
                      and (:apenasAtivos = false or p.active = true)
                    """,
            nativeQuery = true)
    Page<LinhaDeValorDeStock> valorDoStock(
            @Param("tenantId") UUID tenantId,
            @Param("apenasAtivos") boolean apenasAtivos, Pageable paginacao);

    /** Totais do valor do stock, sobre todos os produtos (nao so a pagina). */
    @Query(value = """
            select coalesce(sum(round(s.quantity * coalesce(c.custo_unitario, 0), 2)), 0)
                       as totalDeCusto,
                   coalesce(sum(round(s.quantity * coalesce(c.venda_unitaria, 0), 2)), 0)
                       as totalDeVenda
            from products p
            join current_stock s on s.product_id = p.id
            left join (
                select su.product_id,
                       (array_agg(su.cost_price order by su.factor desc))[1]
                           / (array_agg(su.factor order by su.factor desc))[1]
                           as custo_unitario,
                       (array_agg(su.sale_price order by su.factor asc))[1]
                           / (array_agg(su.factor order by su.factor asc))[1]
                           as venda_unitaria
                from sale_units su
                where su.tenant_id = :tenantId
                group by su.product_id
            ) c on c.product_id = p.id
            where p.tenant_id = :tenantId
              and (:apenasAtivos = false or p.active = true)
            """, nativeQuery = true)
    TotaisDeStock totaisDoStock(
            @Param("tenantId") UUID tenantId,
            @Param("apenasAtivos") boolean apenasAtivos);

    /**
     * Linhas para o export CSV: uma linha por item vendido, com os dados da
     * venda repetidos. Inclui as vendas canceladas, com o estado na linha, para
     * o ficheiro servir de historico completo.
     *
     * <p>O nome do produto vem de {@code sale_items}, nao de {@code products}:
     * e a copia do momento da venda, e um produto renomeado desde entao nao
     * deve mudar o que o ficheiro diz que se vendeu.
     */
    @Query(value = """
            select v.id             as vendaId,
                   v.number         as numero,
                   v.sold_at        as criadoEm,
                   v.status         as estado,
                   v.payment_method as formaPagamento,
                   v.discount       as descontoDaVenda,
                   v.total          as totalDaVenda,
                   i.product_name   as produto,
                   i.unit_name      as nivel,
                   i.factor         as fatorBase,
                   i.quantity       as quantidade,
                   i.quantity * i.factor as unidadesBase,
                   i.unit_price     as precoVenda,
                   i.unit_cost      as precoCompra,
                   i.line_total     as totalDaLinha,
                   round((i.unit_price - i.unit_cost) * i.quantity, 2) as lucroDaLinha
            from sale_items i
            join sales v on v.id = i.sale_id
            where i.tenant_id = :tenantId
              and v.sold_at >= :de
              and v.sold_at < :ate
            order by v.sold_at, v.id, i.product_name
            """, nativeQuery = true)
    List<LinhaDeExport> linhasParaExport(
            @Param("tenantId") UUID tenantId,
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate);

    // ------------------------------------------------------------- projecoes

    interface LinhaDoDia {
        LocalDate getDia();

        long getVendas();

        BigDecimal getReceita();

        BigDecimal getDesconto();

        BigDecimal getLucro();
    }

    interface LinhaDeFormaPagamento {
        String getFormaPagamento();

        long getVendas();

        BigDecimal getReceita();
    }

    interface LinhaDeProdutoVendido {
        UUID getProdutoId();

        String getNome();

        String getUnidadeBase();

        BigDecimal getUnidadesBase();

        BigDecimal getReceita();

        BigDecimal getLucro();

        long getVendas();
    }

    interface LinhaDeValorDeStock {
        UUID getProdutoId();

        String getNome();

        String getUnidadeBase();

        BigDecimal getStock();

        BigDecimal getCustoUnitario();

        BigDecimal getVendaUnitaria();

        BigDecimal getValorDeCusto();

        BigDecimal getValorDeVenda();
    }

    interface TotaisDeStock {
        BigDecimal getTotalDeCusto();

        BigDecimal getTotalDeVenda();
    }

    interface LinhaDeExport {
        UUID getVendaId();

        /** O numero humano da venda, sequencial na loja. */
        Long getNumero();

        /** timestamptz chega como Instant; o fuso e aplicado ao escrever o CSV. */
        java.time.Instant getCriadoEm();

        String getEstado();

        String getFormaPagamento();

        BigDecimal getDescontoDaVenda();

        BigDecimal getTotalDaVenda();

        String getProduto();

        String getNivel();

        BigDecimal getFatorBase();

        BigDecimal getQuantidade();

        BigDecimal getUnidadesBase();

        BigDecimal getPrecoVenda();

        BigDecimal getPrecoCompra();

        BigDecimal getTotalDaLinha();

        BigDecimal getLucroDaLinha();
    }
}
