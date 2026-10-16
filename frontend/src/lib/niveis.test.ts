import { describe, expect, it } from 'vitest';
import { abreviarPorNiveis, decompor, formatarPorNiveis, plural } from './niveis';

/** Castle Lite: a caixa leva 4 embalagens, e vende-se das duas formas. */
const CASTLE = {
  unidadeBase: 'embalagem',
  niveis: [
    { nome: 'Caixa', fatorBase: 4 },
    { nome: 'Embalagem', fatorBase: 1 },
  ],
};

/** Cigarros: caixa de 200, maço de 20, unidade. */
const CIGARROS = {
  unidadeBase: 'unidade',
  niveis: [
    { nome: 'Caixa', fatorBase: 200 },
    { nome: 'Maço', fatorBase: 20 },
    { nome: 'Unidade', fatorBase: 1 },
  ],
};

describe('decompor', () => {
  it('reparte pelo maior nível primeiro', () => {
    // Duas caixas, menos uma embalagem: 7.
    const { partes, resto } = decompor(7, CASTLE.niveis);

    expect(partes).toEqual([
      { nome: 'Caixa', quantidade: 1 },
      { nome: 'Embalagem', quantidade: 3 },
    ]);
    expect(resto).toBe(0);
  });

  it('não inventa níveis vazios', () => {
    const { partes } = decompor(8, CASTLE.niveis);

    expect(partes).toEqual([{ nome: 'Caixa', quantidade: 2 }]);
  });

  it('usa os três níveis quando é preciso', () => {
    // 1 caixa (200) + 2 maços (40) + 7 unidades.
    const { partes } = decompor(247, CIGARROS.niveis);

    expect(partes).toEqual([
      { nome: 'Caixa', quantidade: 1 },
      { nome: 'Maço', quantidade: 2 },
      { nome: 'Unidade', quantidade: 7 },
    ]);
  });

  it('deixa no resto o que não enche nenhum nível', () => {
    // Só há nível de 4; 7 dá uma caixa e sobram 3 unidades base.
    const { partes, resto } = decompor(7, [{ nome: 'Caixa', fatorBase: 4 }]);

    expect(partes).toEqual([{ nome: 'Caixa', quantidade: 1 }]);
    expect(resto).toBe(3);
  });

  it('aguenta fatores que não são múltiplos uns dos outros', () => {
    // 10 com níveis de 6 e de 4: um de 6, e sobram 4 — que o nível de 4 leva.
    const { partes, resto } = decompor(10, [
      { nome: 'Grade', fatorBase: 6 },
      { nome: 'Pack', fatorBase: 4 },
    ]);

    expect(partes).toEqual([
      { nome: 'Grade', quantidade: 1 },
      { nome: 'Pack', quantidade: 1 },
    ]);
    expect(resto).toBe(0);
  });

  it('ignora níveis com fator inválido', () => {
    const { partes } = decompor(5, [
      { nome: 'Estragado', fatorBase: 0 },
      { nome: 'Embalagem', fatorBase: 1 },
    ]);

    expect(partes).toEqual([{ nome: 'Embalagem', quantidade: 5 }]);
  });

  it('com stock a zero não devolve partes', () => {
    expect(decompor(0, CASTLE.niveis)).toEqual({ partes: [], resto: 0 });
  });

  it('mantém o sinal de uma quantidade negativa', () => {
    const { partes } = decompor(-7, CASTLE.niveis);

    expect(partes).toEqual([
      { nome: 'Caixa', quantidade: -1 },
      { nome: 'Embalagem', quantidade: -3 },
    ]);
  });
});

describe('formatarPorNiveis', () => {
  it('diz o stock como se diz na loja', () => {
    expect(formatarPorNiveis(7, CASTLE)).toBe('1 caixa e 3 embalagens');
  });

  it('não mostra níveis vazios', () => {
    expect(formatarPorNiveis(8, CASTLE)).toBe('2 caixas');
    expect(formatarPorNiveis(3, CASTLE)).toBe('3 embalagens');
  });

  it('junta três níveis com vírgulas e um "e"', () => {
    expect(formatarPorNiveis(247, CIGARROS)).toBe('1 caixa, 2 maços e 7 unidades');
  });

  it('põe o resto na unidade base', () => {
    expect(
      formatarPorNiveis(7, { unidadeBase: 'embalagem', niveis: [{ nome: 'Caixa', fatorBase: 4 }] }),
    ).toBe('1 caixa e 3 embalagens');
  });

  it('sem stock, diz zero em vez de ficar em branco', () => {
    expect(formatarPorNiveis(0, CASTLE)).toBe('0 embalagens');
  });

  it('usa o singular quando é um só', () => {
    expect(formatarPorNiveis(4, CASTLE)).toBe('1 caixa');
    expect(formatarPorNiveis(1, CASTLE)).toBe('1 embalagem');
  });
});

describe('abreviarPorNiveis', () => {
  it('encurta para onde não cabe a frase', () => {
    expect(abreviarPorNiveis(7, CASTLE)).toBe('1 cai + 3 emb');
    expect(abreviarPorNiveis(247, CIGARROS)).toBe('1 cai + 2 maç + 7 uni');
  });

  it('com zero, continua a dizer alguma coisa', () => {
    expect(abreviarPorNiveis(0, CASTLE)).toBe('0 emb');
  });
});

describe('plural', () => {
  it('trata os nomes que aparecem num armazém', () => {
    expect(plural('caixa', 2)).toBe('caixas');
    expect(plural('embalagem', 3)).toBe('embalagens');
    expect(plural('cartão', 2)).toBe('cartões');
    expect(plural('barril', 2)).toBe('barris');
    expect(plural('pack', 2)).toBe('packs');
  });

  it('deixa o singular em paz', () => {
    expect(plural('caixa', 1)).toBe('caixa');
    expect(plural('embalagem', 1)).toBe('embalagem');
  });

  it('não duplica o s de quem já o tem', () => {
    expect(plural('lápis', 2)).toBe('lápis');
  });
});
