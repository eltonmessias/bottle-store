package com.bottlestore.sale;

import com.bottlestore.auth.UtilizadorAtual;
import com.bottlestore.common.Datas;
import com.bottlestore.common.PaginaResposta;
import com.bottlestore.sale.dto.VendaPedido;
import com.bottlestore.sale.dto.ResumoDeVendas;
import com.bottlestore.sale.dto.VendaResposta;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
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
@RequestMapping("/api/sales")
public class VendaController {

    private final VendaService servico;
    private final UtilizadorAtual utilizador;

    public VendaController(VendaService servico, UtilizadorAtual utilizador) {
        this.servico = servico;
        this.utilizador = utilizador;
    }

    /**
     * Lista vendas de um intervalo de dias (inclusive).
     *
     * @param de     primeiro dia; por omissao, hoje
     * @param ate    ultimo dia; por omissao, igual a {@code de}
     * @param estado filtro opcional: {@code ativa} ou {@code cancelada}
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public PaginaResposta<VendaResposta> listar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate,
            @RequestParam(required = false) EstadoVenda estado,
            @PageableDefault(size = 20) Pageable paginacao) {

        LocalDate primeiroDia = de == null ? Datas.hoje() : de;
        LocalDate ultimoDia = ate == null ? primeiroDia : ate;

        OffsetDateTime inicio = Datas.inicioDoDia(primeiroDia);
        OffsetDateTime fim = Datas.fimDoDia(ultimoDia);

        return PaginaResposta.de(servico.listar(inicio, fim, estado, paginacao));
    }

    /** Os numeros do periodo inteiro, para o ecra nao somar so a pagina. */
    @GetMapping("/summary")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ResumoDeVendas resumo(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate) {

        LocalDate primeiroDia = de == null ? Datas.hoje() : de;
        LocalDate ultimoDia = ate == null ? primeiroDia : ate;

        return servico.resumo(Datas.inicioDoDia(primeiroDia), Datas.fimDoDia(ultimoDia));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public VendaResposta porId(@PathVariable UUID id) {
        return servico.porId(id);
    }

    /**
     * Registra uma venda e devolve o recibo.
     *
     * <p>Idempotente pelo {@code id} enviado pelo cliente: reenviar a mesma
     * venda depois de uma falha de rede devolve a venda ja registada e nao mexe
     * no stock.
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public ResponseEntity<VendaResposta> criar(@Valid @RequestBody VendaPedido pedido) {
        VendaResposta venda = servico.criar(pedido, utilizador.idOuNulo());
        return ResponseEntity.status(HttpStatus.CREATED).body(venda);
    }

    /**
     * Cancela a venda e repõe o stock. A venda mantém-se no histórico.
     *
     * <p>Só o dono cancela: é a operação que mexe no stock e nos relatórios
     * depois do facto.
     */
    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public VendaResposta cancelar(@PathVariable UUID id) {
        return servico.cancelar(id, utilizador.idOuNulo());
    }
}
