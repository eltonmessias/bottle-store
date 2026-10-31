package com.bottlestore.report;

import com.bottlestore.common.Datas;
import com.bottlestore.common.PaginaResposta;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.report.RelatorioRepository.LinhaDeExport;
import com.bottlestore.report.dto.ProdutoMaisVendido;
import com.bottlestore.report.dto.RelatorioDiario;
import com.bottlestore.report.dto.RelatorioDiario.DiaDeVendas;
import com.bottlestore.report.dto.RelatorioDiario.ReceitaPorForma;
import com.bottlestore.report.dto.RelatorioDiario.Totais;
import com.bottlestore.report.dto.ValorDoStock;
import com.bottlestore.report.dto.ValorDoStock.ProdutoEmStock;
import com.bottlestore.tenant.ContextoDoTenant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Relatorios de vendas, lucro e stock. */
@Service
public class RelatorioService {

    /** Limite de dias por relatorio, para nao se pedir um intervalo enorme. */
    private static final long MAXIMO_DE_DIAS = 366;

    private final RelatorioRepository relatorios;

    public RelatorioService(RelatorioRepository relatorios) {
        this.relatorios = relatorios;
    }

    @Transactional(readOnly = true)
    public RelatorioDiario diario(LocalDate de, LocalDate ate) {
        Intervalo intervalo = Intervalo.de(de, ate);

        List<DiaDeVendas> dias = relatorios
                .porDia(ContextoDoTenant.exigir(), intervalo.inicio(), intervalo.fim(),
                        Datas.FUSO_SQL)
                .stream()
                .map(DiaDeVendas::de)
                .toList();

        List<ReceitaPorForma> porForma = relatorios
                .porFormaDePagamento(ContextoDoTenant.exigir(), intervalo.inicio(),
                        intervalo.fim())
                .stream()
                .map(ReceitaPorForma::de)
                .toList();

        return new RelatorioDiario(
                intervalo.primeiroDia(), intervalo.ultimoDia(), dias, Totais.somar(dias), porForma);
    }

    @Transactional(readOnly = true)
    public List<ProdutoMaisVendido> maisVendidos(LocalDate de, LocalDate ate, int limite) {
        Intervalo intervalo = Intervalo.de(de, ate);
        return relatorios.maisVendidos(ContextoDoTenant.exigir(), intervalo.inicio(),
                        intervalo.fim(), limite).stream()
                .map(ProdutoMaisVendido::de)
                .toList();
    }

    @Transactional(readOnly = true)
    public ValorDoStock valorDoStock(boolean apenasAtivos, Pageable paginacao) {
        var loja = ContextoDoTenant.exigir();
        var totais = relatorios.totaisDoStock(loja, apenasAtivos);
        var pagina = relatorios.valorDoStock(loja, apenasAtivos, paginacao);

        return new ValorDoStock(
                totais.getTotalDeCusto(),
                totais.getTotalDeVenda(),
                PaginaResposta.de(pagina, ProdutoEmStock::de));
    }

    @Transactional(readOnly = true)
    public List<LinhaDeExport> linhasParaExport(LocalDate de, LocalDate ate) {
        Intervalo intervalo = Intervalo.de(de, ate);
        return relatorios.linhasParaExport(ContextoDoTenant.exigir(), intervalo.inicio(),
                intervalo.fim());
    }

    /**
     * Intervalo de dias pedido, ja convertido para instantes no fuso do
     * negocio. Por omissao, hoje.
     */
    private record Intervalo(
            LocalDate primeiroDia,
            LocalDate ultimoDia,
            java.time.OffsetDateTime inicio,
            java.time.OffsetDateTime fim) {

        static Intervalo de(LocalDate de, LocalDate ate) {
            LocalDate primeiro = de == null ? Datas.hoje() : de;
            LocalDate ultimo = ate == null ? primeiro : ate;

            if (ultimo.isBefore(primeiro)) {
                throw new RegraNegocioException("INTERVALO_INVALIDO",
                        "A data final não pode ser anterior à data inicial.");
            }
            long dias = java.time.temporal.ChronoUnit.DAYS.between(primeiro, ultimo) + 1;
            if (dias > MAXIMO_DE_DIAS) {
                throw new RegraNegocioException("INTERVALO_INVALIDO",
                        "O intervalo não pode ter mais de %d dias.".formatted(MAXIMO_DE_DIAS));
            }
            return new Intervalo(primeiro, ultimo,
                    Datas.inicioDoDia(primeiro), Datas.fimDoDia(ultimo));
        }
    }
}
