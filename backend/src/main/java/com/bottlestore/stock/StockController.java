package com.bottlestore.stock;

import com.bottlestore.auth.UtilizadorAtual;
import com.bottlestore.common.PaginaResposta;
import com.bottlestore.stock.dto.MovimentoPedido;
import com.bottlestore.stock.dto.MovimentoResposta;
import com.bottlestore.stock.dto.StockResposta;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stock")
public class StockController {

    private final StockService servico;
    private final UtilizadorAtual utilizador;

    public StockController(StockService servico, UtilizadorAtual utilizador) {
        this.servico = servico;
        this.utilizador = utilizador;
    }

    /**
     * Stock atual por produto, com alerta de stock minimo.
     *
     * @param abaixoDoMinimo quando verdadeiro, devolve so os produtos em alerta
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('DONO', 'FUNCIONARIO')")
    public PaginaResposta<StockResposta> listar(
            @RequestParam(defaultValue = "true") boolean ativos,
            @RequestParam(defaultValue = "false") boolean abaixoDoMinimo,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20) Pageable paginacao) {
        return PaginaResposta.de(
                servico.listar(ativos, abaixoDoMinimo, q, paginacao), StockResposta::de);
    }

    /**
     * Registra uma entrada de mercadoria ou um ajuste.
     *
     * <p>Idempotente pelo {@code id} enviado pelo cliente: reenviar o mesmo
     * pedido depois de uma falha de rede nunca duplica o movimento.
     */
    @PostMapping("/movements")
    @PreAuthorize("hasAnyRole('DONO', 'FUNCIONARIO')")
    public ResponseEntity<MovimentoResposta> registar(
            @Valid @RequestBody MovimentoPedido pedido) {
        MovimentoStock movimento = servico.registarEntradaOuAjuste(
                pedido, utilizador.idOuNulo());
        MovimentoResposta resposta = MovimentoResposta.de(
                movimento, servico.stockDe(movimento.getProduto().getId()));
        return ResponseEntity.status(HttpStatus.CREATED).body(resposta);
    }

    /** Historico de movimentos de um produto, do mais recente para o mais antigo. */
    @GetMapping("/movements/{produtoId}")
    @PreAuthorize("hasAnyRole('DONO', 'FUNCIONARIO')")
    public PaginaResposta<MovimentoResposta> movimentos(@PathVariable UUID produtoId,
            @PageableDefault(size = 50) Pageable paginacao) {
        return PaginaResposta.de(
                servico.movimentosDoProduto(produtoId, paginacao),
                movimento -> MovimentoResposta.de(movimento, null));
    }
}
