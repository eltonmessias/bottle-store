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
 *   <li>so contam vendas no estado {@code ativa} — as canceladas nao entram;</li>
 *   <li>os precos vem de {@code sale_items}, que guarda a copia do momento da
 *       venda, por isso um relatorio de ontem nao muda se os precos mudarem;</li>
 *   <li>o lucro de cada linha e arredondado a 2 casas antes de somar, para dar
 *       exatamente o mesmo valor que o recibo mostrou.</li>
 * </ul>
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
                select (v.criado_em at time zone :fuso)::date as dia,
                       v.id,
                       v.total,
                       v.desconto,
                       coalesce(sum(round((i.preco_venda - i.preco_compra) * i.quantidade, 2)), 0)
                           - v.desconto as lucro
                from sales v
                left join sale_items i on i.venda_id = v.id
                where v.estado = 'ativa'
                  and v.forma_pagamento <> 'fiado'
                  and v.criado_em >= :de
                  and v.criado_em < :ate
                group by dia, v.id, v.total, v.desconto

                union all

                -- Fiado: conta no dia em que o cliente pagou, e so a parte que
                -- pagou. A proporcao e sobre o total da venda.
                select (r.criado_em at time zone :fuso)::date as dia,
                       r.id,
                       r.valor as total,
                       round(v.desconto * (r.valor / nullif(v.total, 0)), 2) as desconto,
                       round(
                           (coalesce(linhas.lucro, 0) - v.desconto)
                               * (r.valor / nullif(v.total, 0)), 2) as lucro
                from credit_payments r
                join sales v on v.id = r.venda_id
                left join (
                    select i.venda_id,
                           sum(round((i.preco_venda - i.preco_compra) * i.quantidade, 2)) as lucro
                    from sale_items i
                    group by i.venda_id
                ) linhas on linhas.venda_id = v.id
                where v.estado = 'ativa'
                  and r.criado_em >= :de
                  and r.criado_em < :ate
            ) por_venda
            group by por_venda.dia
            order by por_venda.dia
            """, nativeQuery = true)
    List<LinhaDoDia> porDia(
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
            select entradas.forma_pagamento as formaPagamento,
                   count(*)                 as vendas,
                   coalesce(sum(entradas.valor), 0) as receita
            from (
                select v.forma_pagamento, v.total as valor
                from sales v
                where v.estado = 'ativa'
                  and v.forma_pagamento <> 'fiado'
                  and v.criado_em >= :de
                  and v.criado_em < :ate

                union all

                select r.forma_pagamento, r.valor
                from credit_payments r
                join sales v on v.id = r.venda_id
                where v.estado = 'ativa'
                  and r.criado_em >= :de
                  and r.criado_em < :ate
            ) entradas
            group by entradas.forma_pagamento
            order by receita desc
            """, nativeQuery = true)
    List<LinhaDeFormaPagamento> porFormaDePagamento(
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
            select p.id           as produtoId,
                   p.nome         as nome,
                   p.unidade_base as unidadeBase,
                   coalesce(sum(i.quantidade * i.fator_base), 0) as unidadesBase,
                   coalesce(sum(round(i.preco_venda * i.quantidade, 2)), 0) as receita,
                   coalesce(sum(round((i.preco_venda - i.preco_compra) * i.quantidade, 2)), 0)
                       as lucro,
                   count(distinct v.id) as vendas
            from sale_items i
            join sales v    on v.id = i.venda_id
            join products p on p.id = i.produto_id
            where v.estado = 'ativa'
              and v.criado_em >= :de
              and v.criado_em < :ate
            group by p.id, p.nome, p.unidade_base
            order by unidadesBase desc, receita desc
            limit :limite
            """, nativeQuery = true)
    List<LinhaDeProdutoVendido> maisVendidos(
            @Param("de") OffsetDateTime de,
            @Param("ate") OffsetDateTime ate,
            @Param("limite") int limite);

    /**
     * Valor do stock por produto.
     *
     * <p>O custo por unidade base vem do nivel de maior {@code fator_base} — e
     * por ai que a mercadoria entra (compra-se a caixa). O valor de venda vem do
     * nivel de menor {@code fator_base}, que e como se vende ao balcao.
     */
    @Query(value = """
            select p.id            as produtoId,
                   p.nome          as nome,
                   p.unidade_base  as unidadeBase,
                   s.stock         as stock,
                   coalesce(c.custo_unitario, 0) as custoUnitario,
                   coalesce(c.venda_unitaria, 0) as vendaUnitaria,
                   round(s.stock * coalesce(c.custo_unitario, 0), 2) as valorDeCusto,
                   round(s.stock * coalesce(c.venda_unitaria, 0), 2) as valorDeVenda
            from products p
            join stock_atual s on s.produto_id = p.id
            left join (
                select pl.produto_id,
                       (array_agg(pl.preco_compra order by pl.fator_base desc))[1]
                           / (array_agg(pl.fator_base order by pl.fator_base desc))[1]
                           as custo_unitario,
                       (array_agg(pl.preco_venda order by pl.fator_base asc))[1]
                           / (array_agg(pl.fator_base order by pl.fator_base asc))[1]
                           as venda_unitaria
                from product_levels pl
                group by pl.produto_id
            ) c on c.produto_id = p.id
            where (:apenasAtivos = false or p.ativo = true)
            order by valorDeCusto desc, p.nome
            """,
            countQuery = """
                    select count(*) from products p
                    join stock_atual s on s.produto_id = p.id
                    where (:apenasAtivos = false or p.ativo = true)
                    """,
            nativeQuery = true)
    Page<LinhaDeValorDeStock> valorDoStock(
            @Param("apenasAtivos") boolean apenasAtivos, Pageable paginacao);

    /** Totais do valor do stock, sobre todos os produtos (nao so a pagina). */
    @Query(value = """
            select coalesce(sum(round(s.stock * coalesce(c.custo_unitario, 0), 2)), 0)
                       as totalDeCusto,
                   coalesce(sum(round(s.stock * coalesce(c.venda_unitaria, 0), 2)), 0)
                       as totalDeVenda
            from products p
            join stock_atual s on s.produto_id = p.id
            left join (
                select pl.produto_id,
                       (array_agg(pl.preco_compra order by pl.fator_base desc))[1]
                           / (array_agg(pl.fator_base order by pl.fator_base desc))[1]
                           as custo_unitario,
                       (array_agg(pl.preco_venda order by pl.fator_base asc))[1]
                           / (array_agg(pl.fator_base order by pl.fator_base asc))[1]
                           as venda_unitaria
                from product_levels pl
                group by pl.produto_id
            ) c on c.produto_id = p.id
            where (:apenasAtivos = false or p.ativo = true)
            """, nativeQuery = true)
    TotaisDeStock totaisDoStock(@Param("apenasAtivos") boolean apenasAtivos);

    /**
     * Linhas para o export CSV: uma linha por item vendido, com os dados da
     * venda repetidos. Inclui as vendas canceladas, com o estado na linha, para
     * o ficheiro servir de historico completo.
     */
    @Query(value = """
            select v.id              as vendaId,
                   v.criado_em       as criadoEm,
                   v.estado          as estado,
                   v.forma_pagamento as formaPagamento,
                   v.desconto        as descontoDaVenda,
                   v.total           as totalDaVenda,
                   p.nome            as produto,
                   i.nivel_nome      as nivel,
                   i.fator_base      as fatorBase,
                   i.quantidade      as quantidade,
                   i.quantidade * i.fator_base as unidadesBase,
                   i.preco_venda     as precoVenda,
                   i.preco_compra    as precoCompra,
                   round(i.preco_venda * i.quantidade, 2) as totalDaLinha,
                   round((i.preco_venda - i.preco_compra) * i.quantidade, 2) as lucroDaLinha
            from sale_items i
            join sales v    on v.id = i.venda_id
            join products p on p.id = i.produto_id
            where v.criado_em >= :de
              and v.criado_em < :ate
            order by v.criado_em, v.id, p.nome
            """, nativeQuery = true)
    List<LinhaDeExport> linhasParaExport(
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
