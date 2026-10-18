import { describe, expect, it } from 'vitest';
import { NOMES_DE_NIVEL, UNIDADES_BASE, niveisQueNaoBatemCerto } from './unidades';

describe('vocabulário de unidades', () => {
  it('a caixa também pode ser a unidade base', () => {
    // Uma loja que só vende caixas inteiras conta o stock em caixas. Isto
    // faltava, e quem tinha um produto assim não encontrava a palavra.
    const valores = UNIDADES_BASE.map((unidade) => unidade.valor);

    expect(valores).toContain('caixa');
    expect(valores).toContain('grade');
    expect(valores).toContain('barril');
  });

  it('as duas listas dizem as mesmas palavras', () => {
    const base = UNIDADES_BASE.map((unidade) => unidade.valor);
    const niveis = NOMES_DE_NIVEL.map((nivel) => nivel.valor.toLowerCase());

    expect(niveis).toEqual(base);
  });

  it('as unidades base ficam em minúsculas, para caberem no meio de uma frase', () => {
    for (const unidade of UNIDADES_BASE) {
      expect(unidade.valor).toBe(unidade.valor.toLowerCase());
    }
  });

  it('os nomes de nível ficam com inicial maiúscula, para servirem de etiqueta', () => {
    for (const nivel of NOMES_DE_NIVEL) {
      expect(nivel.valor[0]).toBe(nivel.valor[0]?.toUpperCase());
    }
  });

  it('não há palavras repetidas', () => {
    const valores = UNIDADES_BASE.map((unidade) => unidade.valor);

    expect(new Set(valores).size).toBe(valores.length);
  });
});

describe('níveis que não batem certo', () => {
  it('avisa quando a caixa vale menos do que a unidade', () => {
    // O caso real: entrou com os fatores trocados, e o stock conta ao contrário.
    const avisos = niveisQueNaoBatemCerto([
      { nome: 'Unidade', fatorBase: 4 },
      { nome: 'Caixa', fatorBase: 1 },
    ]);

    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatch(/Caixa vale menos do que Unidade/);
  });

  it('cala-se quando as contas batem certo', () => {
    expect(
      niveisQueNaoBatemCerto([
        { nome: 'Caixa', fatorBase: 4 },
        { nome: 'Embalagem', fatorBase: 1 },
      ]),
    ).toEqual([]);
  });

  it('não se mete onde não conhece as palavras', () => {
    expect(
      niveisQueNaoBatemCerto([
        { nome: 'Balde', fatorBase: 1 },
        { nome: 'Tabuleiro', fatorBase: 10 },
      ]),
    ).toEqual([]);
  });

  it('ignora fatores ainda por preencher', () => {
    expect(
      niveisQueNaoBatemCerto([
        { nome: 'Caixa', fatorBase: 0 },
        { nome: 'Unidade', fatorBase: 1 },
      ]),
    ).toEqual([]);
  });
});
