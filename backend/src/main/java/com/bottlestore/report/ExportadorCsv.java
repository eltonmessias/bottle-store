package com.bottlestore.report;

import com.bottlestore.common.Datas;
import com.bottlestore.report.RelatorioRepository.LinhaDeExport;
import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Escreve as vendas em CSV, uma linha por item vendido.
 *
 * <p>Formato pensado para abrir direto no Excel em Portugues: separador
 * {@code ;}, decimais com virgula e BOM UTF-8 a abrir o ficheiro (sem o BOM, o
 * Excel no Windows estraga os acentos).
 */
@Component
public class ExportadorCsv {

    private final String nomeDaLoja;

    public ExportadorCsv(@Value("${app.loja.nome}") String nomeDaLoja) {
        this.nomeDaLoja = nomeDaLoja;
    }


    private static final char SEPARADOR = ';';
    private static final String FIM_DE_LINHA = "\r\n";

    /** O Excel precisa deste prefixo para ler o ficheiro como UTF-8. */
    private static final byte[] BOM_UTF8 = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};

    private static final DateTimeFormatter DATA_E_HORA =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm", Locale.forLanguageTag("pt-MZ"));

    private static final List<String> CABECALHO = List.of(
            "Venda", "Data", "Estado", "Forma de pagamento", "Produto", "Nível",
            "Fator base", "Quantidade", "Unidades base", "Preço de venda", "Preço de compra",
            "Total da linha", "Lucro da linha", "Desconto da venda", "Total da venda");

    public byte[] exportar(List<LinhaDeExport> linhas) {
        StringBuilder csv = new StringBuilder();

        // Primeira linha: de quem sao estas vendas. Sem isto, o ficheiro
        // perde-se entre outros iguais na pasta das transferencias.
        juntar(csv, nomeDaLoja);
        csv.append(FIM_DE_LINHA);

        csv.append(String.join(String.valueOf(SEPARADOR), CABECALHO)).append(FIM_DE_LINHA);

        for (LinhaDeExport linha : linhas) {
            juntar(csv,
                    linha.getVendaId().toString(),
                    linha.getCriadoEm()
                            .atZone(Datas.FUSO_DO_NEGOCIO)
                            .format(DATA_E_HORA),
                    // A base guarda 'completed'/'cancelled'; o ficheiro e para o
                    // dono ler, e ele le portugues. A traducao e a mesma que a
                    // API faz, por isso passa pela enumeracao e nao por um
                    // switch escrito aqui.
                    EstadoVenda.de(linha.getEstado()).getValorApi(),
                    FormaPagamento.de(linha.getFormaPagamento()).getEtiqueta(),
                    linha.getProduto(),
                    linha.getNivel(),
                    numero(linha.getFatorBase()),
                    numero(linha.getQuantidade()),
                    numero(linha.getUnidadesBase()),
                    numero(linha.getPrecoVenda()),
                    numero(linha.getPrecoCompra()),
                    numero(linha.getTotalDaLinha()),
                    numero(linha.getLucroDaLinha()),
                    numero(linha.getDescontoDaVenda()),
                    numero(linha.getTotalDaVenda()));
        }

        byte[] texto = csv.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
        byte[] ficheiro = new byte[BOM_UTF8.length + texto.length];
        System.arraycopy(BOM_UTF8, 0, ficheiro, 0, BOM_UTF8.length);
        System.arraycopy(texto, 0, ficheiro, BOM_UTF8.length, texto.length);
        return ficheiro;
    }

    private static void juntar(StringBuilder csv, String... campos) {
        for (int i = 0; i < campos.length; i++) {
            if (i > 0) {
                csv.append(SEPARADOR);
            }
            csv.append(escapar(campos[i]));
        }
        csv.append(FIM_DE_LINHA);
    }

    /**
     * Protege o campo quando tem separador, aspas ou fim de linha. Aspas a
     * dobrar, como manda o formato CSV.
     */
    private static String escapar(String valor) {
        if (valor == null) {
            return "";
        }
        boolean precisaDeAspas = valor.indexOf(SEPARADOR) >= 0
                || valor.indexOf('"') >= 0
                || valor.indexOf('\n') >= 0
                || valor.indexOf('\r') >= 0;
        if (!precisaDeAspas) {
            return valor;
        }
        return '"' + valor.replace("\"", "\"\"") + '"';
    }

    /** Numero com virgula decimal, como se escreve em Portugues. */
    private static String numero(BigDecimal valor) {
        if (valor == null) {
            return "";
        }
        return valor.toPlainString().replace('.', ',');
    }
}
