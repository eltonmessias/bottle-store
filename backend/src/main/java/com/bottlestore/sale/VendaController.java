package com.bottlestore.sale;

import com.bottlestore.common.PaginaResposta;
import com.bottlestore.sale.dto.VendaPedido;
import com.bottlestore.sale.dto.VendaResposta;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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

    /**
     * Fuso do negocio. Um "dia de vendas" e o dia em Maputo, nao em UTC: sem
     * isto, as vendas do fim da tarde cairiam no dia seguinte nos relatorios.
     */
    public static final ZoneId FUSO_DO_NEGOCIO = ZoneId.of("Africa/Maputo");

    private final VendaService servico;

    public VendaController(VendaService servico) {
        this.servico = servico;
    }

    /**
     * Lista vendas de um intervalo de dias (inclusive).
     *
     * @param de     primeiro dia; por omissao, hoje
     * @param ate    ultimo dia; por omissao, igual a {@code de}
     * @param estado filtro opcional: {@code ativa} ou {@code cancelada}
     */
    @GetMapping
    public PaginaResposta<VendaResposta> listar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate,
            @RequestParam(required = false) EstadoVenda estado,
            @PageableDefault(size = 20) Pageable paginacao) {

        LocalDate primeiroDia = de == null ? LocalDate.now(FUSO_DO_NEGOCIO) : de;
        LocalDate ultimoDia = ate == null ? primeiroDia : ate;

        OffsetDateTime inicio = inicioDoDia(primeiroDia);
        OffsetDateTime fim = inicioDoDia(ultimoDia.plusDays(1));

        return PaginaResposta.de(
                servico.listar(inicio, fim, estado, paginacao), VendaResposta::de);
    }

    @GetMapping("/{id}")
    public VendaResposta porId(@PathVariable UUID id) {
        return VendaResposta.de(servico.porId(id));
    }

    /**
     * Registra uma venda e devolve o recibo.
     *
     * <p>Idempotente pelo {@code id} enviado pelo cliente: reenviar a mesma
     * venda depois de uma falha de rede devolve a venda ja registada e nao mexe
     * no stock.
     */
    @PostMapping
    public ResponseEntity<VendaResposta> criar(@Valid @RequestBody VendaPedido pedido) {
        VendaResposta venda = VendaResposta.de(servico.criar(pedido, null));
        return ResponseEntity.status(HttpStatus.CREATED).body(venda);
    }

    /** Cancela a venda e repõe o stock. A venda mantém-se no histórico. */
    @PostMapping("/{id}/cancel")
    public VendaResposta cancelar(@PathVariable UUID id) {
        return VendaResposta.de(servico.cancelar(id, null));
    }

    private static OffsetDateTime inicioDoDia(LocalDate dia) {
        return dia.atStartOfDay(FUSO_DO_NEGOCIO).toOffsetDateTime();
    }
}
