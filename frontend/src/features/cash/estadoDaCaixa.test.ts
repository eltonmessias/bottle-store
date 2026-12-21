import { describe, expect, it } from 'vitest';
import type { SessaoDeCaixa } from '../../types/dominio';
import { caixaEstaAberta } from './estadoDaCaixa';

const MEIO_DIA = new Date('2026-11-15T12:00:00Z').getTime();

function caixa(parcial: Partial<SessaoDeCaixa>): SessaoDeCaixa {
  return {
    id: 'c1',
    estado: 'aberta',
    abertaPor: 'Jorge',
    abertaEm: '2026-11-15T08:00:00Z',
    expiraEm: '2026-11-15T20:00:00Z',
    fechadaPor: null,
    fechadaEm: null,
    nota: null,
    fundo: 0,
    esperado: 0,
    contado: null,
    diferenca: null,
    ...parcial,
  };
}

describe('caixaEstaAberta', () => {
  it('aberta e com hora por chegar é aberta', () => {
    expect(caixaEstaAberta(caixa({}), MEIO_DIA)).toBe(true);
  });

  it('fechada é fechada', () => {
    expect(caixaEstaAberta(caixa({ estado: 'fechada', id: null }), MEIO_DIA)).toBe(false);
  });

  it('expirada é fechada', () => {
    expect(caixaEstaAberta(caixa({ estado: 'expirada' }), MEIO_DIA)).toBe(false);
  });

  it('diz "aberta" mas a hora já passou: está fechada', () => {
    /*
     * O servidor só conta como aberta uma caixa com `expires_at > now()`. A
     * resposta guardada não se actualiza sozinha: fica a dizer "aberta"
     * depois da hora de fecho, e quem olhasse só para o estado deixava
     * vender numa caixa que o servidor já recusa.
     */
    const jaFechou = caixa({ expiraEm: '2026-11-15T11:00:00Z' });

    expect(jaFechou.estado).toBe('aberta');
    expect(caixaEstaAberta(jaFechou, MEIO_DIA)).toBe(false);
  });

  it('mesmo à hora exacta já não está aberta', () => {
    // O servidor usa `>`, não `>=`.
    expect(caixaEstaAberta(caixa({ expiraEm: '2026-11-15T12:00:00Z' }), MEIO_DIA)).toBe(false);
  });

  it('sem resposta não se sabe, e isso não é o mesmo que fechada', () => {
    // Sem rede trata-se como desconhecido: o balcão continua a vender e a
    // venda fica na fila. Trancar aqui era fechar a loja por causa da
    // internet.
    expect(caixaEstaAberta(undefined, MEIO_DIA)).toBeNull();
    expect(caixaEstaAberta(null, MEIO_DIA)).toBeNull();
  });

  it('uma hora que não se lê não tranca ninguém', () => {
    expect(caixaEstaAberta(caixa({ expiraEm: 'quarta-feira' }), MEIO_DIA)).toBe(true);
    expect(caixaEstaAberta(caixa({ expiraEm: null }), MEIO_DIA)).toBe(true);
  });
});
