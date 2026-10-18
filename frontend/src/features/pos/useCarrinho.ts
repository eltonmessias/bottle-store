import { useCallback, useMemo, useReducer, useState } from 'react';
import type { FormaPagamento, NivelDeVenda, Produto, VendaParaGravar } from '../../types/dominio';
import {
  faltaParaConfirmar,
  problemasDeStock,
  subtotalDe,
  totalDaVenda,
  trocoDe,
  type LinhaDoCarrinho,
  type ProblemaDeStock,
} from './calculos';

/**
 * O carrinho do balcão.
 *
 * Guarda as linhas e a forma de pagamento; as contas vêm todas de `calculos`,
 * que são funções puras e testadas à parte.
 */

type Acao =
  | { tipo: 'adicionar'; produto: Produto; nivel: NivelDeVenda; quantidade: number }
  | { tipo: 'mudarQuantidade'; chave: string; quantidade: number }
  | { tipo: 'remover'; chave: string }
  | { tipo: 'limpar' };

/** Uma linha é identificada pelo produto e pelo nível em que se está a vender. */
export function chaveDaLinha(produtoId: string, nivelId: string): string {
  return `${produtoId}:${nivelId}`;
}

function reduzir(linhas: LinhaDoCarrinho[], acao: Acao): LinhaDoCarrinho[] {
  switch (acao.tipo) {
    case 'adicionar': {
      const { produto, nivel, quantidade } = acao;
      const chave = chaveDaLinha(produto.id, nivel.id);

      // Vender duas vezes o mesmo nível junta na mesma linha, em vez de criar
      // outra igual.
      const jaNoCarrinho = linhas.find(
        (linha) => chaveDaLinha(linha.produtoId, linha.nivelId) === chave,
      );
      if (jaNoCarrinho) {
        return linhas.map((linha) =>
          chaveDaLinha(linha.produtoId, linha.nivelId) === chave
            ? { ...linha, quantidade: linha.quantidade + quantidade }
            : linha,
        );
      }

      return [
        ...linhas,
        {
          produtoId: produto.id,
          produtoNome: produto.nome,
          unidadeBase: produto.unidadeBase,
          nivelId: nivel.id,
          nivelNome: nivel.nome,
          fatorBase: nivel.fatorBase,
          precoVenda: nivel.precoVenda,
          quantidade,
        },
      ];
    }

    case 'mudarQuantidade': {
      if (acao.quantidade <= 0) {
        return linhas.filter(
          (linha) => chaveDaLinha(linha.produtoId, linha.nivelId) !== acao.chave,
        );
      }
      return linhas.map((linha) =>
        chaveDaLinha(linha.produtoId, linha.nivelId) === acao.chave
          ? { ...linha, quantidade: acao.quantidade }
          : linha,
      );
    }

    case 'remover':
      return linhas.filter((linha) => chaveDaLinha(linha.produtoId, linha.nivelId) !== acao.chave);

    case 'limpar':
      return [];

    default:
      return linhas;
  }
}

export interface Carrinho {
  linhas: LinhaDoCarrinho[];
  desconto: number;
  formaPagamento: FormaPagamento;
  valorRecebido: number;
  /** Quem fica a dever, quando a venda é fiada. */
  clienteId: string | null;

  subtotal: number;
  total: number;
  troco: number;
  totalDeArtigos: number;
  problemas: ProblemaDeStock[];
  prontoAConfirmar: boolean;
  /** O que falta para se poder confirmar, ou `null` se não falta nada. */
  faltaParaConfirmar: string | null;
  vazio: boolean;

  adicionar: (produto: Produto, nivel: NivelDeVenda, quantidade?: number) => void;
  mudarQuantidade: (chave: string, quantidade: number) => void;
  remover: (chave: string) => void;
  limpar: () => void;
  definirDesconto: (valor: number) => void;
  definirFormaPagamento: (forma: FormaPagamento) => void;
  definirValorRecebido: (valor: number) => void;
  definirCliente: (id: string | null) => void;

  /** Converte o carrinho no corpo do pedido, com o id gerado no cliente. */
  paraPedido: (id: string) => VendaParaGravar;
}

/**
 * @param stockPorProduto stock atual por produto, em unidades base, para o
 *                        aviso imediato de stock insuficiente
 */
export function useCarrinho(stockPorProduto: Map<string, number> = new Map()): Carrinho {
  const [linhas, despachar] = useReducer(reduzir, []);
  const [desconto, setDesconto] = useState(0);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>('dinheiro');
  const [valorRecebido, setValorRecebido] = useState(0);
  const [clienteId, setClienteId] = useState<string | null>(null);

  const subtotal = useMemo(() => subtotalDe(linhas), [linhas]);
  const total = useMemo(() => totalDaVenda(subtotal, desconto), [subtotal, desconto]);
  const troco = useMemo(
    () => trocoDe(formaPagamento, valorRecebido, total),
    [formaPagamento, valorRecebido, total],
  );
  const problemas = useMemo(
    () => problemasDeStock(linhas, stockPorProduto),
    [linhas, stockPorProduto],
  );

  const falta = useMemo(
    () =>
      faltaParaConfirmar({
        linhas,
        desconto,
        subtotal,
        total,
        formaPagamento,
        valorRecebido,
        problemas,
        clienteId,
      }),
    [linhas, desconto, subtotal, total, formaPagamento, valorRecebido, problemas, clienteId],
  );

  const adicionar = useCallback(
    (produto: Produto, nivel: NivelDeVenda, quantidade = 1) =>
      despachar({ tipo: 'adicionar', produto, nivel, quantidade }),
    [],
  );

  const mudarQuantidade = useCallback(
    (chave: string, quantidade: number) =>
      despachar({ tipo: 'mudarQuantidade', chave, quantidade }),
    [],
  );

  const remover = useCallback((chave: string) => despachar({ tipo: 'remover', chave }), []);

  const limpar = useCallback(() => {
    despachar({ tipo: 'limpar' });
    setDesconto(0);
    setValorRecebido(0);
    setFormaPagamento('dinheiro');
  }, []);

  const definirFormaPagamento = useCallback((forma: FormaPagamento) => {
    setFormaPagamento(forma);
    // Sem troco nas formas eletrónicas: o valor recebido deixa de fazer sentido.
    if (forma !== 'dinheiro') {
      setValorRecebido(0);
    }
  }, []);

  const paraPedido = useCallback(
    (id: string): VendaParaGravar => ({
      id,
      itens: linhas.map((linha) => ({
        produtoId: linha.produtoId,
        nivelId: linha.nivelId,
        quantidade: linha.quantidade,
      })),
      desconto,
      formaPagamento,
      valorRecebido: formaPagamento === 'dinheiro' ? valorRecebido : null,
      clienteId: formaPagamento === 'fiado' ? clienteId : null,
    }),
    [linhas, desconto, formaPagamento, valorRecebido, clienteId],
  );

  return {
    linhas,
    desconto,
    formaPagamento,
    valorRecebido,
    clienteId,
    subtotal,
    total,
    troco,
    totalDeArtigos: linhas.reduce((soma, linha) => soma + linha.quantidade, 0),
    problemas,
    prontoAConfirmar: falta === null,
    faltaParaConfirmar: falta,
    vazio: linhas.length === 0,
    adicionar,
    mudarQuantidade,
    remover,
    limpar,
    definirDesconto: setDesconto,
    definirFormaPagamento,
    definirValorRecebido: setValorRecebido,
    definirCliente: setClienteId,
    paraPedido,
  };
}
