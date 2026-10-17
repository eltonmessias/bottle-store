import { describe, expect, it } from 'vitest';

/**
 * As classes do HTML têm de existir no CSS.
 *
 * O ecrã de produtos escrevia `niveis__item` e a folha de estilo definia
 * `niveis-lista__item`: ninguém reparou, porque nada falha — a lista
 * simplesmente aparece sem estilo nenhum, e num telemóvel isso lia-se como
 * uma frase corrida. Um sistema de desenho só se mantém se a ligação entre as
 * duas pontas for verificada; havia mais sete sítios assim.
 *
 * Os ficheiros vêm por `import.meta.glob` e não do sistema de ficheiros: é o
 * mesmo que o Vite já usa para construir a aplicação, e não obriga a tipos de
 * Node num projeto que corre no browser.
 */

const FOLHAS = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true });
const COMPONENTES = import.meta.glob('../**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Classes que vivem fora da folha de estilo e por isso não se procuram lá. */
const DE_FORA = new Set([
  // O NavLink marca a ligação ativa; a regra está escrita como `&.active`.
  'active',
]);

/** Classes definidas na folha de estilo, incluindo as que só existem em media queries. */
function classesDefinidas(): Set<string> {
  const definidas = new Set<string>();

  for (const css of Object.values(FOLHAS) as string[]) {
    for (const [, nome] of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      definidas.add(nome!);
    }
  }
  return definidas;
}

/**
 * Classes escritas nos componentes.
 *
 * Apanha o que está em `className="..."` e os literais dentro de
 * `className={...}` — ternários e template strings incluídos. O que vem logo
 * a seguir a `===` é um valor a comparar, não uma classe, e fica de fora.
 */
function classesUsadas(): Map<string, Set<string>> {
  const usadas = new Map<string, Set<string>>();

  for (const [caminho, codigo] of Object.entries(COMPONENTES) as [string, string][]) {
    if (caminho.endsWith('.test.tsx')) {
      continue;
    }

    for (const [, atributo] of codigo.matchAll(/className=(\{[\s\S]*?\}|"[^"]*")/g)) {
      for (const [, comparacao, , texto] of atributo!.matchAll(/([=!]==\s*)?(["'`])([^"'`]*)\2/g)) {
        if (comparacao) {
          continue;
        }
        for (const nome of texto!.trim().split(/\s+/)) {
          // Nomes montados em tempo de execução não se podem verificar aqui.
          if (!nome || nome.includes('$') || nome.includes('.')) {
            continue;
          }
          usadas.set(nome, (usadas.get(nome) ?? new Set()).add(caminho));
        }
      }
    }
  }
  return usadas;
}

describe('classes do sistema de desenho', () => {
  it('lê mesmo os ficheiros do projeto', () => {
    // Sem isto, um glob que deixasse de encontrar nada passava o teste calado.
    expect(Object.keys(FOLHAS).length).toBeGreaterThan(3);
    expect(Object.keys(COMPONENTES).length).toBeGreaterThan(20);
  });

  it('toda a classe escrita num componente existe na folha de estilo', () => {
    const definidas = classesDefinidas();
    const orfas = [...classesUsadas()]
      .filter(([nome]) => !definidas.has(nome) && !DE_FORA.has(nome))
      .map(([nome, onde]) => `${nome} (${[...onde].join(', ')})`);

    expect(orfas).toEqual([]);
  });
});
