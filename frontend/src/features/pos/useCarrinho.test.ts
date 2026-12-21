import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { NivelDeVenda, Produto } from '../../types/dominio';
import { chaveDaLinha, useCarrinho } from './useCarrinho';

const CAIXA: NivelDeVenda = {
  id: 'caixa',
  nome: 'Caixa',
  fatorBase: 200,
  precoCompra: 7000,
  precoVenda: 8000,
  ordem: 2,
};

const UNIDADE: NivelDeVenda = {
  id: 'unidade',
  nome: 'Unidade',
  fatorBase: 1,
  precoCompra: 35,
  precoVenda: 50,
  ordem: 1,
};

const CIGARROS: Produto = {
  id: 'cigarros',
  nome: 'Cigarros SM',
  categoriaId: null,
  categoriaNome: null,
  unidadeBase: 'unidade',
  stockInicial: 1000,
  stockMinimo: 100,
  ativo: true,
  stockAtual: 1000,
  abaixoDoMinimo: false,
  niveis: [CAIXA, UNIDADE],
};

function comStock(unidades = 1000) {
  return renderHook(() => useCarrinho(new Map([[CIGARROS.id, unidades]])));
}

describe('useCarrinho', () => {
  it('começa vazio', () => {
    const { result } = comStock();

    expect(result.current.vazio).toBe(true);
    expect(result.current.subtotal).toBe(0);
    expect(result.current.prontoAConfirmar).toBe(false);
  });

  it('adiciona um nível e calcula o subtotal', () => {
    const { result } = comStock();

    act(() => result.current.adicionar(CIGARROS, CAIXA));

    expect(result.current.linhas).toHaveLength(1);
    expect(result.current.linhas[0]).toMatchObject({
      produtoNome: 'Cigarros SM',
      nivelNome: 'Caixa',
      fatorBase: 200,
      precoVenda: 8000,
      quantidade: 1,
    });
    expect(result.current.subtotal).toBe(8000);
    expect(result.current.total).toBe(8000);
  });

  it('o mesmo nível duas vezes junta na mesma linha', () => {
    const { result } = comStock();

    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.adicionar(CIGARROS, CAIXA, 2));

    expect(result.current.linhas).toHaveLength(1);
    expect(result.current.linhas[0]?.quantidade).toBe(3);
    expect(result.current.subtotal).toBe(24000);
  });

  it('níveis diferentes do mesmo produto são linhas separadas', () => {
    const { result } = comStock();

    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.adicionar(CIGARROS, UNIDADE, 4));

    expect(result.current.linhas).toHaveLength(2);
    // 8000 + 4 x 50
    expect(result.current.subtotal).toBe(8200);
  });

  it('mudar a quantidade atualiza o total', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, UNIDADE));

    act(() => result.current.mudarQuantidade(chaveDaLinha('cigarros', 'unidade'), 10));

    expect(result.current.subtotal).toBe(500);
  });

  it('pôr a quantidade a zero tira a linha', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, UNIDADE));

    act(() => result.current.mudarQuantidade(chaveDaLinha('cigarros', 'unidade'), 0));

    expect(result.current.vazio).toBe(true);
  });

  it('remove uma linha', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.adicionar(CIGARROS, UNIDADE));

    act(() => result.current.remover(chaveDaLinha('cigarros', 'caixa')));

    expect(result.current.linhas).toHaveLength(1);
    expect(result.current.linhas[0]?.nivelNome).toBe('Unidade');
  });

  it('limpar deixa tudo como no início da venda seguinte', () => {
    const { result } = comStock();
    act(() => {
      result.current.adicionar(CIGARROS, CAIXA);
      result.current.definirDesconto(500);
      result.current.definirFormaPagamento('mpesa');
    });

    act(() => result.current.limpar());

    expect(result.current.vazio).toBe(true);
    expect(result.current.desconto).toBe(0);
    expect(result.current.valorRecebido).toBe(0);
    expect(result.current.formaPagamento).toBe('dinheiro');
  });

  // ------------------------------------------------------------- pagamento

  it('o desconto reduz o total', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));

    act(() => result.current.definirDesconto(500));

    expect(result.current.subtotal).toBe(8000);
    expect(result.current.total).toBe(7500);
  });

  it('em dinheiro, calcula o troco', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, UNIDADE, 5));

    act(() => {
      result.current.definirDesconto(20);
      result.current.definirValorRecebido(500);
    });

    expect(result.current.total).toBe(230);
    expect(result.current.troco).toBe(270);
    expect(result.current.prontoAConfirmar).toBe(true);
  });

  it('em dinheiro, não deixa confirmar com valor a menos', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));

    act(() => result.current.definirValorRecebido(100));

    expect(result.current.prontoAConfirmar).toBe(false);
  });

  it('mudar para M-Pesa limpa o valor recebido e o troco', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.definirValorRecebido(10000));

    act(() => result.current.definirFormaPagamento('mpesa'));

    expect(result.current.valorRecebido).toBe(0);
    expect(result.current.troco).toBe(0);
    expect(result.current.prontoAConfirmar).toBe(true);
  });

  // ----------------------------------------------------------------- stock

  /*
   * O stock deixou de ser um aviso na altura de confirmar e passou a ser um
   * travão na entrada. Ao balcão, deixar escrever 4 quando só há 3 custa a
   * quantidade já dita em voz alta e um desfazer à frente da fila.
   */

  it('não deixa pôr um nível que o stock não dá', () => {
    const { result } = comStock(150);

    // A caixa vale 200 unidades e só há 150.
    act(() => result.current.adicionar(CIGARROS, CAIXA));

    expect(result.current.linhas).toHaveLength(0);
    expect(result.current.limiteDeStock).toBe('Não há mais stock para vender à caixa.');
  });

  it('corta a quantidade no que o stock dá, em vez de recusar tudo', () => {
    const { result } = comStock(450);

    // Pedidas 3 caixas (600 unidades); só dão 2.
    act(() => result.current.adicionar(CIGARROS, CAIXA, 3));

    expect(result.current.linhas[0]?.quantidade).toBe(2);
    expect(result.current.limiteDeStock).toBe('Só dá para 2 caixas.');
  });

  it('o stock é do produto e não do nível: uma linha tira espaço à outra', () => {
    const { result } = comStock(250);

    act(() => result.current.adicionar(CIGARROS, CAIXA));
    // A caixa já levou 200; sobram 50 unidades, não 60.
    act(() => result.current.adicionar(CIGARROS, UNIDADE, 60));

    expect(result.current.linhas[1]?.quantidade).toBe(50);
    expect(result.current.limiteDeStock).toBe('Só dá para 50 unidades.');
    // E nunca se chega ao aviso de confirmação, porque o carrinho nunca passa.
    expect(result.current.problemas).toHaveLength(0);
  });

  it('o campo da quantidade também não passa do stock', () => {
    const { result } = comStock(250);
    act(() => result.current.adicionar(CIGARROS, UNIDADE));
    const chave = chaveDaLinha(CIGARROS.id, UNIDADE.id);

    act(() => result.current.mudarQuantidade(chave, 900));

    expect(result.current.linhas[0]?.quantidade).toBe(250);
  });

  it('o mais pára no teto, e o máximo de cada linha diz onde é', () => {
    const { result } = comStock(3);
    act(() => result.current.adicionar(CIGARROS, UNIDADE, 3));
    const chave = chaveDaLinha(CIGARROS.id, UNIDADE.id);

    expect(result.current.maximoPorLinha.get(chave)).toBe(3);

    act(() => result.current.mudarQuantidade(chave, 4));

    expect(result.current.linhas[0]?.quantidade).toBe(3);
  });

  it('o espaço de um nível conta o que já está no carrinho', () => {
    const { result } = comStock(250);

    expect(result.current.espacoParaNivel(CIGARROS.id, UNIDADE.id, 1)).toBe(250);

    act(() => result.current.adicionar(CIGARROS, CAIXA));

    expect(result.current.espacoParaNivel(CIGARROS.id, UNIDADE.id, 1)).toBe(50);
    // Já não há espaço para outra caixa, e é isto que desliga o botão.
    expect(result.current.espacoParaNivel(CIGARROS.id, CAIXA.id, 200)).toBe(0);
  });

  it('sem catálogo não se trava nada', () => {
    // Stock desconhecido: a venda segue e quem decide é o servidor. Travar
    // aqui fechava o balcão sempre que o catálogo não tivesse chegado.
    const { result } = renderHook(() => useCarrinho(new Map()));

    act(() => result.current.adicionar(CIGARROS, CAIXA, 99));

    expect(result.current.linhas[0]?.quantidade).toBe(99);
    expect(result.current.limiteDeStock).toBeNull();
  });

  it('tirar do carrinho limpa o aviso do travão', () => {
    const { result } = comStock(150);
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    expect(result.current.limiteDeStock).not.toBeNull();

    act(() => result.current.remover(chaveDaLinha(CIGARROS.id, CAIXA.id)));

    expect(result.current.limiteDeStock).toBeNull();
  });

  // ---------------------------------------------------------------- pedido

  it('converte o carrinho no pedido para a API', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA, 2));
    act(() => result.current.adicionar(CIGARROS, UNIDADE, 3));
    act(() => {
      result.current.definirDesconto(100);
      result.current.definirValorRecebido(20000);
    });

    const pedido = result.current.paraPedido('venda-1');

    expect(pedido).toEqual({
      id: 'venda-1',
      vendidaEm: expect.any(String),
      itens: [
        { produtoId: 'cigarros', nivelId: 'caixa', quantidade: 2 },
        { produtoId: 'cigarros', nivelId: 'unidade', quantidade: 3 },
      ],
      desconto: 100,
      formaPagamento: 'dinheiro',
      valorRecebido: 20000,
      // Só o fiado leva cliente: numa venda a pronto ninguém fica a dever.
      clienteId: null,
    });
  });

  it('não manda valor recebido nas formas eletrónicas', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.definirFormaPagamento('emola'));

    expect(result.current.paraPedido('venda-2').valorRecebido).toBeNull();
  });

  // ----------------------------------------------------------------- fiado

  it('o fiado leva o cliente e não leva dinheiro', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => {
      result.current.definirFormaPagamento('fiado');
      result.current.definirCliente('alberto');
    });

    const pedido = result.current.paraPedido('venda-2');

    expect(pedido.clienteId).toBe('alberto');
    expect(pedido.valorRecebido).toBeNull();
    expect(result.current.troco).toBe(0);
    expect(result.current.prontoAConfirmar).toBe(true);
  });

  it('fiar sem cliente não se confirma, e diz porquê', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => result.current.definirFormaPagamento('fiado'));

    expect(result.current.prontoAConfirmar).toBe(false);
    expect(result.current.faltaParaConfirmar).toMatch(/Escolha o cliente/);
  });

  it('o cliente só vai no pedido quando a venda é fiada', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, CAIXA));
    act(() => {
      result.current.definirCliente('alberto');
      result.current.definirFormaPagamento('mpesa');
    });

    expect(result.current.paraPedido('venda-3').clienteId).toBeNull();
  });

  /*
   * Uma venda sem rede pode esperar horas na fila, e o servidor so sabe a
   * hora a que ela chegou. Sem esta, a venda de sexta a noite que sobe no
   * sabado conta no sabado -- e o relatorio do dia fica errado nos dois.
   */
  it('o pedido leva a hora a que a venda foi feita, e nao a do envio', () => {
    const { result } = comStock();
    act(() => result.current.adicionar(CIGARROS, UNIDADE));

    const antes = Date.now();
    const pedido = result.current.paraPedido('venda-2');
    const depois = Date.now();

    const carimbo = new Date(pedido.vendidaEm ?? '').getTime();
    expect(carimbo).toBeGreaterThanOrEqual(antes);
    expect(carimbo).toBeLessThanOrEqual(depois);
  });
});
