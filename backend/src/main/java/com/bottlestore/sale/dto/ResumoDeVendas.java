package com.bottlestore.sale.dto;

import java.math.BigDecimal;

/**
 * Os numeros do periodo inteiro, nao os da pagina que esta no ecra.
 *
 * <p>O ecra de vendas somava o que tinha a mao — as vinte vendas da pagina — e
 * dizia-o em letras pequenas. Um total que muda quando se carrega em "Seguinte"
 * nao e um total: e uma armadilha para quem fecha a caixa ao fim do dia.
 *
 * @param vendas     quantas vendas ativas no periodo
 * @param recebido   soma dos totais das vendas ativas
 * @param vendaMedia recebido a dividir pelas vendas ativas; zero se nao houver
 * @param canceladas quantas vendas canceladas no periodo
 */
public record ResumoDeVendas(
        long vendas,
        BigDecimal recebido,
        BigDecimal vendaMedia,
        long canceladas) {
}
