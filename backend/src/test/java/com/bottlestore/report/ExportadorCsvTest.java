package com.bottlestore.report;

import static org.assertj.core.api.Assertions.assertThat;

import com.bottlestore.report.RelatorioRepository.LinhaDeExport;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Formato do ficheiro CSV: separador, decimais, acentos e campos protegidos. */
@DisplayName("ExportadorCsv")
class ExportadorCsvTest {

    private final ExportadorCsv exportador = new ExportadorCsv("Big Brother");

    /** Implementacao simples da projecao, para testar sem base de dados. */
    private record Linha(
            UUID vendaId, Long numero, Instant criadoEm, String estado, String formaPagamento,
            BigDecimal descontoDaVenda, BigDecimal totalDaVenda, String produto, String nivel,
            BigDecimal fatorBase, BigDecimal quantidade, BigDecimal unidadesBase,
            BigDecimal precoVenda, BigDecimal precoCompra, BigDecimal totalDaLinha,
            BigDecimal lucroDaLinha) implements LinhaDeExport {

        @Override
        public UUID getVendaId() {
            return vendaId;
        }

        @Override
        public Long getNumero() {
            return numero;
        }

        @Override
        public Instant getCriadoEm() {
            return criadoEm;
        }

        @Override
        public String getEstado() {
            return estado;
        }

        @Override
        public String getFormaPagamento() {
            return formaPagamento;
        }

        @Override
        public BigDecimal getDescontoDaVenda() {
            return descontoDaVenda;
        }

        @Override
        public BigDecimal getTotalDaVenda() {
            return totalDaVenda;
        }

        @Override
        public String getProduto() {
            return produto;
        }

        @Override
        public String getNivel() {
            return nivel;
        }

        @Override
        public BigDecimal getFatorBase() {
            return fatorBase;
        }

        @Override
        public BigDecimal getQuantidade() {
            return quantidade;
        }

        @Override
        public BigDecimal getUnidadesBase() {
            return unidadesBase;
        }

        @Override
        public BigDecimal getPrecoVenda() {
            return precoVenda;
        }

        @Override
        public BigDecimal getPrecoCompra() {
            return precoCompra;
        }

        @Override
        public BigDecimal getTotalDaLinha() {
            return totalDaLinha;
        }

        @Override
        public BigDecimal getLucroDaLinha() {
            return lucroDaLinha;
        }
    }

    private static Linha linha(String produto, String nivel) {
        return new Linha(
                UUID.fromString("11111111-1111-1111-1111-111111111111"),
                7L,
                // 10:30 em UTC = 12:30 em Maputo (UTC+2)
                OffsetDateTime.of(2026, 10, 16, 10, 30, 0, 0, ZoneOffset.UTC).toInstant(),
                "ativa", "mpesa",
                new BigDecimal("100.00"), new BigDecimal("7900.00"),
                produto, nivel,
                new BigDecimal("200.000"), new BigDecimal("1.000"), new BigDecimal("200.000"),
                new BigDecimal("8000.00"), new BigDecimal("7000.00"),
                new BigDecimal("8000.00"), new BigDecimal("1000.00"));
    }

    private String texto(byte[] ficheiro) {
        return new String(ficheiro, StandardCharsets.UTF_8);
    }

    @Test
    @DisplayName("começa com BOM UTF-8, para o Excel não estragar os acentos")
    void comecaComBom() {
        byte[] ficheiro = exportador.exportar(List.of());

        assertThat(ficheiro[0]).isEqualTo((byte) 0xEF);
        assertThat(ficheiro[1]).isEqualTo((byte) 0xBB);
        assertThat(ficheiro[2]).isEqualTo((byte) 0xBF);
    }

    @Test
    @DisplayName("o cabeçalho está em Português e separado por ponto e vírgula")
    void cabecalhoEmPortugues() {
        String csv = texto(exportador.exportar(List.of()));

        // A primeira linha comeca pelo BOM, que o Excel precisa, e diz de quem
        // sao estas vendas.
        assertThat(csv.lines().findFirst().orElseThrow().replace("﻿", ""))
                .isEqualTo("Big Brother");

        assertThat(csv.lines().skip(2).findFirst().orElseThrow()).isEqualTo(
                "Venda;Data;Estado;Forma de pagamento;Produto;Nível;Fator base;Quantidade;"
                        + "Unidades base;Preço de venda;Preço de compra;Total da linha;"
                        + "Lucro da linha;Desconto da venda;Total da venda");
    }

    @Test
    @DisplayName("os números saem com vírgula decimal")
    void numerosComVirgula() {
        String csv = texto(exportador.exportar(List.of(linha("Cigarros SM", "Caixa"))));
        String linhaDeDados = csv.lines().skip(3).findFirst().orElseThrow();

        assertThat(linhaDeDados)
                .contains(";8000,00;7000,00;8000,00;1000,00;100,00;7900,00")
                .contains(";200,000;1,000;200,000;");
    }

    @Test
    @DisplayName("a data sai no fuso do negócio e a forma de pagamento com o nome")
    void dataNoFusoDoNegocio() {
        String csv = texto(exportador.exportar(List.of(linha("Cigarros SM", "Caixa"))));

        assertThat(csv).contains("2026-10-16 12:30").contains("M-Pesa");
    }

    @Test
    @DisplayName("um nome com ponto e vírgula fica entre aspas")
    void campoComSeparador() {
        String csv = texto(exportador.exportar(List.of(linha("Vinho; tinto", "Garrafa"))));

        assertThat(csv).contains("\"Vinho; tinto\"");
    }

    @Test
    @DisplayName("aspas dentro de um nome são duplicadas")
    void campoComAspas() {
        String csv = texto(exportador.exportar(List.of(linha("Cerveja \"2M\"", "Grade"))));

        assertThat(csv).contains("\"Cerveja \"\"2M\"\"\"");
    }

    @Test
    @DisplayName("cada linha termina em CRLF")
    void fimDeLinhaCrlf() {
        String csv = texto(exportador.exportar(List.of(linha("Cigarros SM", "Caixa"))));

        assertThat(csv).endsWith("\r\n");
        // Nome da loja, linha em branco, cabeçalho e a venda.
        assertThat(csv.split("\r\n")).hasSize(4);
    }
}
