import { describe, expect, it } from 'vitest';
import {
  arredondar,
  faltaParaConfirmar,
  maximoDoNivel,
  podeConfirmar,
  problemasDeStock,
  quantidadeQueCabe,
  subtotalDe,
  totalDaLinha,
  totalDaVenda,
  trocoDe,
  unidadesBaseDaLinha,
  unidadesBasePorProduto,
  type LinhaDoCarrinho,
} from './calculos';

/** Cigarros SM: caixa de 200 a 8000 MT; unidade a 50 MT. */
function caixa(quantidade = 1): LinhaDoCarrinho {
  return {
    produtoId: 'cigarros',
    produtoNome: 'Cigarros SM',
    unidadeBase: 'unidade',
    nivelId: 'caixa',
    nivelNome: 'Caixa',
    fatorBase: 200,
    precoVenda: 8000,
    quantidade,
  };
}

function unidade(quantidade = 1): LinhaDoCarrinho {
  return {
    produtoId: 'cigarros',
    produtoNome: 'Cigarros SM',
    unidadeBase: 'unidade',
    nivelId: 'unidade',
    nivelNome: 'Unidade',
    fatorBase: 1,
    precoVenda: 50,
    quantidade,
  };
}

describe('arredondar', () => {
  it('fica em duas casas', () => {
    expect(arredondar(10.456)).toBe(10.46);
    expect(arredondar(10.454)).toBe(10.45);
  });

  it('não sofre com o erro das vírgulas flutuantes', () => {
    expect(arredondar(0.1 + 0.2)).toBe(0.3);
    expect(arredondar(1.005)).toBe(1.01);
  });
});

describe('totais das linhas', () => {
  it('o total da linha é preço × quantidade', () => {
    expect(totalDaLinha(caixa(2))).toBe(16000);
    expect(totalDaLinha(unidade(3))).toBe(150);
  });

  it('a linha retira quantidade × fator base do stock', () => {
    expect(unidadesBaseDaLinha(caixa(2))).toBe(400);
    expect(unidadesBaseDaLinha(unidade(7))).toBe(7);
  });

  it('o subtotal soma as linhas', () => {
    expect(subtotalDe([caixa(2), unidade(3)])).toBe(16150);
  });

  it('um carrinho vazio vale zero', () => {
    expect(subtotalDe([])).toBe(0);
  });
});

describe('desconto e total', () => {
  it('o desconto sai do total', () => {
    expect(totalDaVenda(16150, 150)).toBe(16000);
  });

  it('sem desconto, o total é o subtotal', () => {
    expect(totalDaVenda(8000, 0)).toBe(8000);
  });

  it('o total nunca fica negativo', () => {
    expect(totalDaVenda(100, 500)).toBe(0);
  });
});

describe('troco', () => {
  it('em dinheiro, é o recebido menos o total', () => {
    expect(trocoDe('dinheiro', 500, 230)).toBe(270);
  });

  it('é zero quando o recebido é exatamente o total', () => {
    expect(trocoDe('dinheiro', 230, 230)).toBe(0);
  });

  it('não há troco nas formas eletrónicas', () => {
    expect(trocoDe('mpesa', 500, 230)).toBe(0);
    expect(trocoDe('emola', 500, 230)).toBe(0);
    expect(trocoDe('cartao', 500, 230)).toBe(0);
  });

  it('nunca é negativo', () => {
    expect(trocoDe('dinheiro', 100, 230)).toBe(0);
  });
});

describe('stock', () => {
  it('soma as unidades base do mesmo produto em linhas diferentes', () => {
    const porProduto = unidadesBasePorProduto([caixa(1), unidade(60)]);

    expect(porProduto.get('cigarros')).toBe(260);
  });

  it('avisa quando o stock não chega', () => {
    const problemas = problemasDeStock([caixa(1)], new Map([['cigarros', 150]]));

    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toMatchObject({
      produtoNome: 'Cigarros SM',
      pedido: 200,
      disponivel: 150,
    });
  });

  it('o aviso conta as duas linhas do mesmo produto juntas', () => {
    // 1 caixa (200) + 60 unidades = 260, mas só há 250.
    const problemas = problemasDeStock([caixa(1), unidade(60)], new Map([['cigarros', 250]]));

    expect(problemas[0]?.pedido).toBe(260);
  });

  it('não avisa quando o stock chega exatamente', () => {
    expect(problemasDeStock([caixa(1)], new Map([['cigarros', 200]]))).toEqual([]);
  });

  it('não inventa avisos para produtos cujo stock ainda não carregou', () => {
    expect(problemasDeStock([caixa(1)], new Map())).toEqual([]);
  });
});

describe('podeConfirmar', () => {
  const base = {
    linhas: [caixa(1)],
    desconto: 0,
    subtotal: 8000,
    total: 8000,
    formaPagamento: 'mpesa' as const,
    valorRecebido: 0,
    problemas: [],
    clienteId: null,
  };

  it('aceita uma venda bem preenchida', () => {
    expect(podeConfirmar(base)).toBe(true);
  });

  it('recusa um carrinho vazio', () => {
    expect(podeConfirmar({ ...base, linhas: [] })).toBe(false);
  });

  it('recusa quando falta stock', () => {
    const problemas = [
      {
        produtoId: 'cigarros',
        produtoNome: 'Cigarros SM',
        unidadeBase: 'unidade',
        pedido: 200,
        disponivel: 10,
      },
    ];

    expect(podeConfirmar({ ...base, problemas })).toBe(false);
  });

  it('recusa um desconto maior do que o total', () => {
    expect(podeConfirmar({ ...base, desconto: 9000, total: 0 })).toBe(false);
  });

  it('em dinheiro, recusa um valor recebido abaixo do total', () => {
    expect(podeConfirmar({ ...base, formaPagamento: 'dinheiro', valorRecebido: 100 })).toBe(false);
  });

  it('em dinheiro, aceita o valor exato', () => {
    expect(podeConfirmar({ ...base, formaPagamento: 'dinheiro', valorRecebido: 8000 })).toBe(true);
  });

  it('recusa fiar sem dizer a quem', () => {
    // Fiar sem cliente é mercadoria que sai e nunca mais aparece.
    expect(podeConfirmar({ ...base, formaPagamento: 'fiado' })).toBe(false);
    expect(faltaParaConfirmar({ ...base, formaPagamento: 'fiado' })).toMatch(/Escolha o cliente/);
  });

  it('aceita o fiado com cliente, sem pedir dinheiro nenhum', () => {
    expect(podeConfirmar({ ...base, formaPagamento: 'fiado', clienteId: 'alberto' })).toBe(true);
  });
});

describe('maximoDoNivel', () => {
  const stock = (unidades: number) => new Map([['cigarros', unidades]]);

  it('conta quantos níveis inteiros o stock dá', () => {
    expect(
      maximoDoNivel({
        linhas: [],
        produtoId: 'cigarros',
        nivelId: 'caixa',
        fatorBase: 200,
        stockPorProduto: stock(450),
      }),
    ).toBe(2);
  });

  it('não perde um nível nas sobras das vírgulas flutuantes', () => {
    /*
     * Uma dose de 0,05 garrafas é o caso real do whisky. Com uma garrafa em
     * stock e uma dose já no carrinho sobram 0,95 garrafas, e em JavaScript
     * 0.95 / 0.05 dá 18,999999999999996 — o floor disso tirava uma dose ao
     * balcão. São 19 doses, e as 19 vendem-se.
     */
    const dose: LinhaDoCarrinho = {
      produtoId: 'whisky',
      produtoNome: 'Whisky',
      unidadeBase: 'garrafa',
      nivelId: 'dose',
      nivelNome: 'Dose',
      fatorBase: 0.05,
      precoVenda: 250,
      quantidade: 1,
    };

    expect(
      maximoDoNivel({
        linhas: [dose],
        produtoId: 'whisky',
        // Outro nível do mesmo produto, para a dose já no carrinho contar.
        nivelId: 'dose-dupla',
        fatorBase: 0.05,
        stockPorProduto: new Map([['whisky', 1]]),
      }),
    ).toBe(19);
  });

  it('sem stock conhecido não há máximo', () => {
    expect(
      maximoDoNivel({
        linhas: [],
        produtoId: 'cigarros',
        nivelId: 'caixa',
        fatorBase: 200,
        stockPorProduto: new Map(),
      }),
    ).toBeNull();
  });

  it('um nível que não vale nada não tem máximo que se calcule', () => {
    // Dividir por zero daria Infinity, e por um negativo daria um máximo ao
    // contrário. Nos dois casos quem decide passa a ser o servidor.
    for (const fatorBase of [0, -1]) {
      expect(
        maximoDoNivel({
          linhas: [],
          produtoId: 'cigarros',
          nivelId: 'estranho',
          fatorBase,
          stockPorProduto: stock(100),
        }),
      ).toBeNull();
    }
  });
});

describe('quantidadeQueCabe', () => {
  const stock = (unidades: number) => new Map([['cigarros', unidades]]);
  const pedido = (pedida: number, unidades: number) =>
    quantidadeQueCabe({
      pedida,
      linhas: [],
      produtoId: 'cigarros',
      nivelId: 'caixa',
      nivelNome: 'Caixa',
      fatorBase: 200,
      stockPorProduto: stock(unidades),
    });

  it('deixa passar o que cabe, sem dizer nada', () => {
    expect(pedido(2, 450)).toEqual({ quantidade: 2, aviso: null });
  });

  it('corta no que cabe e diz quanto é', () => {
    expect(pedido(3, 450)).toEqual({ quantidade: 2, aviso: 'Só dá para 2 caixas.' });
  });

  it('não deixa passar nada quando não há, e diz porquê', () => {
    expect(pedido(1, 150)).toEqual({
      quantidade: 0,
      aviso: 'Não há mais stock para vender à caixa.',
    });
  });

  it('a frase concorda com o género da unidade', () => {
    const { aviso } = quantidadeQueCabe({
      pedida: 1,
      linhas: [],
      produtoId: 'cigarros',
      nivelId: 'maco',
      nivelNome: 'Maço',
      fatorBase: 20,
      stockPorProduto: stock(5),
    });

    expect(aviso).toBe('Não há mais stock para vender ao maço.');
  });
});
