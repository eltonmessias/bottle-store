package com.bottlestore.sale;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Guarda as enumeracoes de venda em minusculas, como o esquema exige. */
public final class ConversoresDeVenda {

    private ConversoresDeVenda() {
    }

    @Converter(autoApply = true)
    public static class FormaPagamentoConversor
            implements AttributeConverter<FormaPagamento, String> {

        @Override
        public String convertToDatabaseColumn(FormaPagamento forma) {
            return forma == null ? null : forma.getValorBd();
        }

        @Override
        public FormaPagamento convertToEntityAttribute(String valor) {
            return valor == null ? null : FormaPagamento.de(valor);
        }
    }

    @Converter(autoApply = true)
    public static class EstadoVendaConversor implements AttributeConverter<EstadoVenda, String> {

        @Override
        public String convertToDatabaseColumn(EstadoVenda estado) {
            return estado == null ? null : estado.getValorBd();
        }

        @Override
        public EstadoVenda convertToEntityAttribute(String valor) {
            return valor == null ? null : EstadoVenda.de(valor);
        }
    }
}
