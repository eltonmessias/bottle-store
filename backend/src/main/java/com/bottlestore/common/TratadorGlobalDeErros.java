package com.bottlestore.common;

import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;

/**
 * Tratamento central de erros. Todas as respostas de erro da API tem o mesmo
 * corpo: {@code { codigo, mensagem, detalhes }}, com a mensagem em Portugues.
 */
@RestControllerAdvice
public class TratadorGlobalDeErros {

    private static final Logger log = LoggerFactory.getLogger(TratadorGlobalDeErros.class);

    /** Pedido mal preenchido: devolve o erro de cada campo. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErroResposta> validacao(MethodArgumentNotValidException excecao) {
        Map<String, String> porCampo = new LinkedHashMap<>();
        excecao.getBindingResult().getFieldErrors().forEach(erro ->
                porCampo.putIfAbsent(erro.getField(), erro.getDefaultMessage()));
        excecao.getBindingResult().getGlobalErrors().forEach(erro ->
                porCampo.putIfAbsent(erro.getObjectName(), erro.getDefaultMessage()));

        return ResponseEntity.badRequest().body(new ErroResposta(
                "VALIDACAO", "Há campos inválidos no pedido.", porCampo));
    }

    /**
     * Validacao falhada num parametro de metodo (ex.: {@code @Min} num
     * {@code @RequestParam}).
     *
     * <p>O Spring 6.1 passou a levantar isto em vez de
     * {@code ConstraintViolationException}, e sem este tratador caia no
     * apanha-tudo: a API respondia 500 "erro inesperado" a um pedido que
     * estava simplesmente mal preenchido. Valia para qualquer endpoint com
     * restricoes nos parametros, nao so para um.
     */
    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ErroResposta> validacaoDeParametros(
            HandlerMethodValidationException excecao) {
        Map<String, String> porCampo = new LinkedHashMap<>();
        excecao.getAllValidationResults().forEach(resultado ->
                resultado.getResolvableErrors().forEach(erro -> porCampo.putIfAbsent(
                        resultado.getMethodParameter().getParameterName(),
                        erro.getDefaultMessage())));

        return ResponseEntity.badRequest().body(new ErroResposta(
                "VALIDACAO", "Há campos inválidos no pedido.", porCampo));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErroResposta> violacaoDeRestricao(ConstraintViolationException excecao) {
        Map<String, String> porCampo = new LinkedHashMap<>();
        excecao.getConstraintViolations().forEach(violacao ->
                porCampo.putIfAbsent(violacao.getPropertyPath().toString(), violacao.getMessage()));

        return ResponseEntity.badRequest().body(new ErroResposta(
                "VALIDACAO", "Há campos inválidos no pedido.", porCampo));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErroResposta> corpoIlegivel(HttpMessageNotReadableException excecao) {
        log.debug("Corpo do pedido ilegível", excecao);
        return ResponseEntity.badRequest().body(ErroResposta.de(
                "PEDIDO_INVALIDO", "O corpo do pedido não é válido."));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErroResposta> tipoErrado(MethodArgumentTypeMismatchException excecao) {
        return ResponseEntity.badRequest().body(ErroResposta.de(
                "PEDIDO_INVALIDO",
                "O valor de '%s' não é válido.".formatted(excecao.getName())));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErroResposta> parametroEmFalta(
            MissingServletRequestParameterException excecao) {
        return ResponseEntity.badRequest().body(ErroResposta.de(
                "PEDIDO_INVALIDO",
                "Falta o parâmetro '%s'.".formatted(excecao.getParameterName())));
    }

    @ExceptionHandler(RecursoNaoEncontradoException.class)
    public ResponseEntity<ErroResposta> naoEncontrado(RecursoNaoEncontradoException excecao) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ErroResposta.de(
                "NAO_ENCONTRADO", excecao.getMessage()));
    }

    @ExceptionHandler(NoHandlerFoundException.class)
    public ResponseEntity<ErroResposta> caminhoDesconhecido(NoHandlerFoundException excecao) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ErroResposta.de(
                "NAO_ENCONTRADO", "O endereço pedido não existe."));
    }

    /** Regras de negocio (inclui stock insuficiente): conflito, nao erro do cliente. */
    /**
     * Email ou password errados.
     *
     * <p>401 e nao 409: e uma falha de autenticacao, e o ecra de entrada
     * precisa de a distinguir de uma regra de negocio qualquer. Tem de estar
     * antes do tratador de {@code RegraNegocioException}, de quem herda.
     */
    @ExceptionHandler(com.bottlestore.auth.CredenciaisInvalidasException.class)
    public ResponseEntity<ErroResposta> credenciais(
            com.bottlestore.auth.CredenciaisInvalidasException excecao) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(ErroResposta.de(
                excecao.getCodigo(), excecao.getMessage()));
    }

    @ExceptionHandler(RegraNegocioException.class)
    public ResponseEntity<ErroResposta> regraDeNegocio(RegraNegocioException excecao) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErroResposta.de(
                excecao.getCodigo(), excecao.getMessage()));
    }

    /**
     * Permissao negada por {@code @PreAuthorize}. Como a excecao nasce dentro da
     * invocacao do controlador, chega aqui em vez de ir ao AccessDeniedHandler
     * da cadeia de seguranca — o corpo e o mesmo nos dois caminhos.
     */
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErroResposta> semPermissao(AccessDeniedException excecao) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ErroResposta.de(
                "SEM_PERMISSAO", "Não tem permissão para esta operação."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErroResposta> integridade(DataIntegrityViolationException excecao) {
        // A causa tecnica fica no log; o utilizador recebe uma mensagem simples.
        log.warn("Violação de integridade na base de dados", excecao);
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ErroResposta.de(
                "CONFLITO", "A operação entra em conflito com dados já existentes."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErroResposta> inesperado(Exception excecao) {
        log.error("Erro inesperado", excecao);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(ErroResposta.de(
                "ERRO_INTERNO", "Ocorreu um erro inesperado. Tente novamente."));
    }
}
