import { describe, expect, it } from 'vitest';
import { NOMES_DE_NIVEL, UNIDADES_BASE } from './unidades';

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
