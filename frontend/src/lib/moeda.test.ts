import { describe, expect, it } from 'vitest';
import { formatMT, formatarQuantidade, paraNumero } from './moeda';

/** O espaço fino que separa os milhares. */
const ESPACO = ' ';

describe('formatMT', () => {
  it('formata milhares com espaço e decimais com vírgula', () => {
    expect(formatMT(1234.5)).toBe(`1${ESPACO}234,50 MT`);
  });

  it('mostra sempre duas casas decimais', () => {
    expect(formatMT(8000)).toBe(`8${ESPACO}000,00 MT`);
    expect(formatMT(50)).toBe('50,00 MT');
    expect(formatMT(0)).toBe('0,00 MT');
  });

  it('agrupa valores grandes de três em três', () => {
    expect(formatMT(1234567.89)).toBe(`1${ESPACO}234${ESPACO}567,89 MT`);
  });

  it('arredonda a duas casas', () => {
    expect(formatMT(0.005)).toBe('0,01 MT');
    expect(formatMT(99.994)).toBe('99,99 MT');
  });

  it('marca os valores negativos com sinal menos', () => {
    expect(formatMT(-250)).toBe('−250,00 MT');
  });

  it('aceita texto, como vem de um campo de formulário', () => {
    expect(formatMT('1234.5')).toBe(`1${ESPACO}234,50 MT`);
    expect(formatMT('1234,5')).toBe(`1${ESPACO}234,50 MT`);
  });

  it('nunca mostra NaN ao balcão', () => {
    expect(formatMT(null)).toBe('0,00 MT');
    expect(formatMT(undefined)).toBe('0,00 MT');
    expect(formatMT('abc')).toBe('0,00 MT');
    expect(formatMT(Number.NaN)).toBe('0,00 MT');
  });
});

describe('formatarQuantidade', () => {
  it('não põe decimais num número inteiro', () => {
    expect(formatarQuantidade(3)).toBe('3');
    expect(formatarQuantidade(200)).toBe('200');
  });

  it('corta os zeros decimais inúteis', () => {
    expect(formatarQuantidade(1.5)).toBe('1,5');
    expect(formatarQuantidade(0.25)).toBe('0,25');
  });

  it('agrupa os milhares', () => {
    expect(formatarQuantidade(12000)).toBe(`12${ESPACO}000`);
  });
});

describe('paraNumero', () => {
  it('lê o que o utilizador escreve', () => {
    expect(paraNumero('1 234,50')).toBe(1234.5);
    expect(paraNumero(`1${ESPACO}234,50`)).toBe(1234.5);
    expect(paraNumero('1234.50')).toBe(1234.5);
  });

  it('devolve zero para o que não é número', () => {
    expect(paraNumero('')).toBe(0);
    expect(paraNumero('  ')).toBe(0);
    expect(paraNumero(null)).toBe(0);
  });
});
