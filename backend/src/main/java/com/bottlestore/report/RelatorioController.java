package com.bottlestore.report;

import com.bottlestore.common.Datas;
import com.bottlestore.report.dto.ProdutoMaisVendido;
import com.bottlestore.report.dto.RelatorioDiario;
import com.bottlestore.report.dto.ValorDoStock;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Relatorios. Em todos, o intervalo de dias e no fuso do negocio e, por
 * omissao, e o dia de hoje.
 */
@RestController
@RequestMapping("/api/reports")
@Validated
// Os relatorios mostram margens e lucro: so o dono.
@PreAuthorize("hasRole('DONO')")
public class RelatorioController {

    private final RelatorioService servico;
    private final ExportadorCsv exportador;

    public RelatorioController(RelatorioService servico, ExportadorCsv exportador) {
        this.servico = servico;
        this.exportador = exportador;
    }

    /** Vendas, receita e lucro por dia, e receita por forma de pagamento. */
    @GetMapping("/daily")
    public RelatorioDiario diario(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate) {
        return servico.diario(de, ate);
    }

    /** Produtos mais vendidos, por quantidade em unidades base. */
    @GetMapping("/top-products")
    public List<ProdutoMaisVendido> maisVendidos(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate,
            @RequestParam(defaultValue = "10")
            @Min(value = 1, message = "O limite tem de ser pelo menos 1.")
            @Max(value = 100, message = "O limite não pode ser maior do que 100.")
            int limite) {
        return servico.maisVendidos(de, ate, limite);
    }

    /** Valor do stock em armazém, ao custo e ao preço de venda. */
    @GetMapping("/stock-value")
    public ValorDoStock valorDoStock(
            @RequestParam(defaultValue = "true") boolean ativos,
            @PageableDefault(size = 50) Pageable paginacao) {
        return servico.valorDoStock(ativos, paginacao);
    }

    /**
     * Exporta as vendas do intervalo em CSV, uma linha por item vendido.
     * Inclui as vendas canceladas, com o estado na linha.
     */
    @GetMapping(value = "/export.csv", produces = "text/csv")
    public ResponseEntity<byte[]> exportarCsv(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate ate) {

        byte[] ficheiro = exportador.exportar(servico.linhasParaExport(de, ate));
        String nome = "vendas-%s.csv".formatted(de == null ? Datas.hoje() : de);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(nome).build().toString())
                .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
                .body(ficheiro);
    }
}
