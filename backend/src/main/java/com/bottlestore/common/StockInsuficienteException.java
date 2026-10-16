package com.bottlestore.common;

import java.math.BigDecimal;

/**
 * O movimento pedido deixaria o stock negativo. Traduzida em HTTP 409.
 *
 * <p>O stock e sempre recalculado a partir do ledger antes de decidir, por isso
 * esta e a palavra final — a verificacao que o cliente faz serve so para dar
 * resposta imediata ao utilizador.
 */
public class StockInsuficienteException extends RegraNegocioException {

    public static final String CODIGO = "STOCK_INSUFICIENTE";

    public StockInsuficienteException(String mensagem) {
        super(CODIGO, mensagem);
    }

    /**
     * @param produto    nome do produto, para a mensagem ser util ao balcao
     * @param disponivel stock atual em unidades base
     * @param pedido     unidades base que o movimento retiraria
     * @param unidade    nome da unidade base (ex.: "unidade", "maço")
     */
    public static StockInsuficienteException de(
            String produto, BigDecimal disponivel, BigDecimal pedido, String unidade) {
        return new StockInsuficienteException(
                "Stock insuficiente para %s: existem %s %s e foram pedidas %s."
                        .formatted(produto, Numeros.semZerosAtras(disponivel), unidade,
                                Numeros.semZerosAtras(pedido)));
    }
}
