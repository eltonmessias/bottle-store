import { describe, expect, it } from 'vitest';
import { aoA, comUnidade, plural, quantos, UNIDADES_BASE } from './unidades';

describe('plural', () => {
  it('acrescenta s ao que é regular', () => {
    expect(plural('Garrafa')).toBe('Garrafas');
    expect(plural('Caixa')).toBe('Caixas');
    expect(plural('Maço')).toBe('Maços');
    expect(plural('Pack')).toBe('Packs');
  });

  it('trata as três excepções do vocabulário', () => {
    expect(plural('Cartão')).toBe('Cartões');
    expect(plural('Barril')).toBe('Barris');
    expect(plural('Embalagem')).toBe('Embalagens');
  });

  it('não duplica o s de quem já está no plural', () => {
    // A unidade pode ser escrita à mão, e há quem escreva "Grades".
    expect(plural('Grades')).toBe('Grades');
  });

  it('aguenta o vazio sem rebentar', () => {
    expect(plural('')).toBe('');
    expect(plural('   ')).toBe('');
  });

  it('pluraliza todo o vocabulário da aplicação sem o estragar', () => {
    // Se alguém acrescentar uma palavra com uma terminação nova, isto não
    // falha — mas a lista abaixo diz o que se espera hoje, e é por ela que
    // se vê que nada ficou "Cartãos".
    const plurais = UNIDADES_BASE.map((u) => plural(u.valor.split(' ')[0] ?? ''));
    expect(plurais).not.toContain('cartãos');
    expect(plurais).not.toContain('barrils');
    expect(plurais).not.toContain('embalagems');
  });
});

describe('comUnidade', () => {
  it('usa o singular para um', () => {
    expect(comUnidade(1, 'garrafa')).toBe('1 garrafa');
  });

  it('e o plural para o resto', () => {
    expect(comUnidade(24, 'garrafa')).toBe('24 garrafas');
    expect(comUnidade(0, 'garrafa')).toBe('0 garrafas');
  });
});

describe('concordância', () => {
  it('pergunta Quantas às femininas', () => {
    expect(quantos('garrafa')).toBe('Quantas');
    expect(quantos('caixa')).toBe('Quantas');
    expect(quantos('unidade')).toBe('Quantas');
    expect(quantos('embalagem')).toBe('Quantas');
    expect(quantos('dose')).toBe('Quantas');
    expect(quantos('grade')).toBe('Quantas');
    expect(quantos('lata')).toBe('Quantas');
  });

  it('e Quantos às masculinas', () => {
    // Sete das dezasseis. Não é um caso de bordo.
    expect(quantos('maço')).toBe('Quantos');
    expect(quantos('copo')).toBe('Quantos');
    expect(quantos('litro')).toBe('Quantos');
    expect(quantos('pack')).toBe('Quantos');
    expect(quantos('pacote')).toBe('Quantos');
    expect(quantos('saco')).toBe('Quantos');
    expect(quantos('fardo')).toBe('Quantos');
    expect(quantos('cartão')).toBe('Quantos');
    expect(quantos('barril')).toBe('Quantos');
  });

  it('diz à ou ao conforme o género', () => {
    expect(aoA('garrafa')).toBe('à');
    expect(aoA('maço')).toBe('ao');
  });

  it('para uma unidade inventada, adivinha pela terminação', () => {
    expect(quantos('cuvete')).toBe('Quantos');
    expect(quantos('bandeja')).toBe('Quantas');
    expect(aoA('balde')).toBe('ao');
  });

  it('não se perde com maiúsculas nem espaços', () => {
    expect(quantos('  Garrafa ')).toBe('Quantas');
    expect(quantos('MAÇO')).toBe('Quantos');
  });
});
