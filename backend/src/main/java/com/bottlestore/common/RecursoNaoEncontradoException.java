package com.bottlestore.common;

/** O recurso pedido nao existe. Traduzida em HTTP 404. */
public class RecursoNaoEncontradoException extends RuntimeException {

    public RecursoNaoEncontradoException(String mensagem) {
        super(mensagem);
    }

    public static RecursoNaoEncontradoException produto(Object id) {
        return new RecursoNaoEncontradoException("Produto não encontrado: " + id);
    }

    public static RecursoNaoEncontradoException categoria(Object id) {
        return new RecursoNaoEncontradoException("Categoria não encontrada: " + id);
    }

    public static RecursoNaoEncontradoException nivel(Object id) {
        return new RecursoNaoEncontradoException("Nível de venda não encontrado: " + id);
    }
}
