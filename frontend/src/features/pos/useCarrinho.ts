import { useCallback, useMemo, useReducer, useState } from 'react';
import type { FormaPagamento, NivelDeVenda, Produto, VendaParaGravar } from '../../types/dominio';
import {
  faltaParaConfirmar,
  maximoDoNivel,
  problemasDeStock,
  quantidadeQueCabe,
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

  /**
   * A última vez que o stock travou a quantidade, dita em palavras. Fica até
   * alguém mexer outra vez no carrinho.
   */
  limiteDeStock: string | null;
  /** Quanto ainda cabe em cada linha; `null` quando o stock é desconhecido. */
  maximoPorLinha: Map<string, number | null>;
  /** Quanto ainda cabe de um nível que talvez nem esteja no carrinho. */
  espacoParaNivel: (produtoId: string, nivelId: string, fatorBase: number) => number | null;

  adicionar: (produto: Produto, nivel: NivelDeVenda, quantidade?: number) => void;
  mudarQuantidade: (chave: string, quantidade: number) => void;
  remover: (chave: string) => void;
  limpar: () => void;
  definirDesconto: (valor: number) => void;
  definirFormaPagamento: (forma: FormaPagamento) => void;
  definirValorRecebido: (valor: number) => void;
  definirCliente: (id: string | null) => void;

  /**
   * Converte o carrinho no corpo do pedido, com o id gerado no cliente e a
   * hora carimbada agora — é agora que a venda acontece, não quando o pedido
   * conseguir sair.
   */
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
  const [limiteDeStock, setLimite] = useState<string | null>(null);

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

  /*
   * O travão fica aqui, e não dentro do reducer, para o reducer continuar a
   * ser uma função do estado e da acção — sem ter de saber o stock, que vem
   * de fora e muda sozinho.
   */
  const adicionar = useCallback(
    (produto: Produto, nivel: NivelDeVenda, quantidade = 1) => {
      const chave = chaveDaLinha(produto.id, nivel.id);
      const jaNoCarrinho = linhas.find(
        (linha) => chaveDaLinha(linha.produtoId, linha.nivelId) === chave,
      );
      const cabe = quantidadeQueCabe({
        pedida: (jaNoCarrinho?.quantidade ?? 0) + quantidade,
        linhas,
        produtoId: produto.id,
        nivelId: nivel.id,
        nivelNome: nivel.nome,
        fatorBase: nivel.fatorBase,
        stockPorProduto,
      });
      setLimite(cabe.aviso);

      // Nada cabe: não se cria uma linha de zero, que o balcão lê como ter
      // acertado no produto errado.
      const aJuntar = cabe.quantidade - (jaNoCarrinho?.quantidade ?? 0);
      if (aJuntar <= 0) {
        return;
      }
      despachar({ tipo: 'adicionar', produto, nivel, quantidade: aJuntar });
    },
    [linhas, stockPorProduto],
  );

  const mudarQuantidade = useCallback(
    (chave: string, quantidade: number) => {
      const linha = linhas.find(
        (candidata) => chaveDaLinha(candidata.produtoId, candidata.nivelId) === chave,
      );
      if (!linha || quantidade <= 0) {
        setLimite(null);
        despachar({ tipo: 'mudarQuantidade', chave, quantidade });
        return;
      }
      const cabe = quantidadeQueCabe({
        pedida: quantidade,
        linhas,
        produtoId: linha.produtoId,
        nivelId: linha.nivelId,
        nivelNome: linha.nivelNome,
        fatorBase: linha.fatorBase,
        stockPorProduto,
      });
      setLimite(cabe.aviso);
      despachar({ tipo: 'mudarQuantidade', chave, quantidade: cabe.quantidade });
    },
    [linhas, stockPorProduto],
  );

  const remover = useCallback((chave: string) => {
    setLimite(null);
    despachar({ tipo: 'remover', chave });
  }, []);

  const maximoPorLinha = useMemo(() => {
    const maximos = new Map<string, number | null>();
    for (const linha of linhas) {
      maximos.set(
        chaveDaLinha(linha.produtoId, linha.nivelId),
        maximoDoNivel({
          linhas,
          produtoId: linha.produtoId,
          nivelId: linha.nivelId,
          fatorBase: linha.fatorBase,
          stockPorProduto,
        }),
      );
    }
    return maximos;
  }, [linhas, stockPorProduto]);

  const espacoParaNivel = useCallback(
    (produtoId: string, nivelId: string, fatorBase: number) => {
      const maximo = maximoDoNivel({ linhas, produtoId, nivelId, fatorBase, stockPorProduto });
      if (maximo === null) {
        return null;
      }
      const jaNoCarrinho = linhas.find(
        (linha) => linha.produtoId === produtoId && linha.nivelId === nivelId,
      );
      return Math.max(maximo - (jaNoCarrinho?.quantidade ?? 0), 0);
    },
    [linhas, stockPorProduto],
  );

  const limpar = useCallback(() => {
    setLimite(null);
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
      vendidaEm: new Date().toISOString(),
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
    limiteDeStock,
    maximoPorLinha,
    espacoParaNivel,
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
