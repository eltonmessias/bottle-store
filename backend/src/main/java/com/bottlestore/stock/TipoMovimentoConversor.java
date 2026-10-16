package com.bottlestore.stock;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Guarda o tipo de movimento em minusculas, como o esquema exige. */
@Converter(autoApply = true)
public class TipoMovimentoConversor implements AttributeConverter<TipoMovimento, String> {

    @Override
    public String convertToDatabaseColumn(TipoMovimento tipo) {
        return tipo == null ? null : tipo.getValorBd();
    }

    @Override
    public TipoMovimento convertToEntityAttribute(String valor) {
        return valor == null ? null : TipoMovimento.de(valor);
    }
}
