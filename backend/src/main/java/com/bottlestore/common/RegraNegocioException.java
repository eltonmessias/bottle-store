package com.bottlestore.common;

/**
 * Uma regra de negocio foi violada. Traduzida em HTTP 409 (conflito), porque o
 * pedido esta bem formado mas nao pode ser aceite no estado atual dos dados.
 */
public class RegraNegocioException extends RuntimeException {

    private final String codigo;

    public RegraNegocioException(String codigo, String mensagem) {
        super(mensagem);
        this.codigo = codigo;
    }

    public RegraNegocioException(String mensagem) {
        this("CONFLITO", mensagem);
    }

    public String getCodigo() {
        return codigo;
    }
}
