package com.bottlestore.report.dto;

import com.bottlestore.report.RelatorioRepository.LinhaDeFormaPagamento;
import com.bottlestore.report.RelatorioRepository.LinhaDoDia;
import com.bottlestore.sale.FormaPagamento;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Relatorio de vendas por dia. So conta vendas ativas.
 *
 * @param dias              uma linha por dia com movimento
 * @param totais            soma do intervalo todo
 * @param porFormaPagamento receita por forma de pagamento no intervalo
 */
public record RelatorioDiario(
        LocalDate de,
        LocalDate ate,
        List<DiaDeVendas> dias,
        Totais totais,
        List<ReceitaPorForma> porFormaPagamento) {

    /** @param lucro soma do lucro das linhas menos os descontos das vendas */
    public record DiaDeVendas(
            LocalDate dia,
            long vendas,
            BigDecimal receita,
            BigDecimal desconto,
            BigDecimal lucro) {

        public static DiaDeVendas de(LinhaDoDia linha) {
            return new DiaDeVendas(linha.getDia(), linha.getVendas(), linha.getReceita(),
                    linha.getDesconto(), linha.getLucro());
        }
    }

    public record Totais(long vendas, BigDecimal receita, BigDecimal desconto, BigDecimal lucro) {

        public static Totais somar(List<DiaDeVendas> dias) {
            return new Totais(
                    dias.stream().mapToLong(DiaDeVendas::vendas).sum(),
                    dias.stream().map(DiaDeVendas::receita)
                            .reduce(BigDecimal.ZERO, BigDecimal::add),
                    dias.stream().map(DiaDeVendas::desconto)
                            .reduce(BigDecimal.ZERO, BigDecimal::add),
                    dias.stream().map(DiaDeVendas::lucro)
                            .reduce(BigDecimal.ZERO, BigDecimal::add));
        }
    }

    /** @param nome nome a mostrar (ex.: "M-Pesa") */
    public record ReceitaPorForma(
            FormaPagamento formaPagamento,
            String nome,
            long vendas,
            BigDecimal receita) {

        public static ReceitaPorForma de(LinhaDeFormaPagamento linha) {
            FormaPagamento forma = FormaPagamento.de(linha.getFormaPagamento());
            return new ReceitaPorForma(
                    forma, forma.getEtiqueta(), linha.getVendas(), linha.getReceita());
        }
    }
}
