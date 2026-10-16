package com.bottlestore.common;

/**
 * Corpo unico de todas as respostas de erro da API.
 *
 * @param codigo   codigo estavel para o cliente decidir o que fazer
 * @param mensagem mensagem em Portugues, pronta a mostrar ao utilizador
 * @param detalhes informacao extra opcional (ex.: erros por campo)
 */
public record ErroResposta(String codigo, String mensagem, Object detalhes) {

    public static ErroResposta de(String codigo, String mensagem) {
        return new ErroResposta(codigo, mensagem, null);
    }
}
