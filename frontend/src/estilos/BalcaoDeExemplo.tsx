import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ContextoDeSessao, type Sessao } from '../features/auth/contexto';
import { chavesDeProdutos } from '../features/products/useProdutos';
import type { Pagina, Produto } from '../types/dominio';

/**
 * O balcão com produtos inventados, sem sessão e sem servidor.
 *
 * Existe por uma razão prática: o balcão é o ecrã que se usa o dia todo, em
 * telemóvel, e não havia como olhar para ele sem entrar na loja de alguém.
 * Medir espaçamentos e tamanhos de letra a olho, em código, não é medir.
 *
 * Só em desenvolvimento — a rota não entra na build de produção, como o
 * catálogo de estilos.
 */

function produto(
  id: string,
  nome: string,
  categoria: string,
  unidadeBase: string,
  stock: number,
  niveis: [string, number, number][],
): Produto {
  return {
    id,
    nome,
    categoriaId: categoria,
    categoriaNome: categoria,
    unidadeBase,
    stockInicial: stock,
    stockMinimo: 24,
    ativo: true,
    stockAtual: stock,
    abaixoDoMinimo: stock < 24,
    niveis: niveis.map(([nomeNivel, fatorBase, precoVenda], indice) => ({
      id: `${id}-${indice}`,
      nome: nomeNivel,
      fatorBase,
      precoCompra: Math.round(precoVenda * 0.75),
      precoVenda,
      ordem: indice + 1,
    })),
  };
}

/* Nomes e preços do género dos que uma bottle store tem mesmo. */
const PRODUTOS: Produto[] = [
  produto('p1', '2M 550ml', 'Cervejas', 'garrafa', 312, [
    ['Garrafa', 1, 90],
    ['Caixa', 24, 2000],
  ]),
  produto('p2', 'Laurentina Preta 550ml', 'Cervejas', 'garrafa', 3, [
    ['Garrafa', 1, 95],
    ['Caixa', 24, 2150],
  ]),
  produto('p3', 'Manica 550ml', 'Cervejas', 'garrafa', 0, [
    ['Garrafa', 1, 90],
    ['Caixa', 24, 2000],
  ]),
  produto('p4', 'Coca-Cola 500ml', 'Refrigerantes', 'garrafa', 96, [
    ['Garrafa', 1, 60],
    ['Pack', 6, 340],
  ]),
  produto('p5', 'Tipo Tinto 1L', 'Vinhos', 'garrafa', 41, [['Garrafa', 1, 450]]),
  produto('p6', 'Cigarros SM', 'Tabaco', 'unidade', 740, [
    ['Unidade', 1, 10],
    ['Maço', 20, 180],
  ]),
  produto('p7', 'Água Namaacha 1.5L', 'Águas', 'garrafa', 58, [
    ['Garrafa', 1, 50],
    ['Caixa', 12, 540],
  ]),
  produto('p8', 'Whisky Jameson 750ml', 'Espirituosas', 'garrafa', 7, [
    ['Dose', 0.05, 250],
    ['Garrafa', 1, 3900],
  ]),
];

const PAGINA: Pagina<Produto> = {
  conteudo: PRODUTOS,
  pagina: 0,
  tamanho: 200,
  total: PRODUTOS.length,
  totalPaginas: 1,
};

const SESSAO: Sessao = {
  aCarregar: false,
  autenticado: true,
  perfil: {
    id: 'exemplo',
    nome: 'Balcão de exemplo',
    papel: 'dono',
    dono: true,
    ativo: true,
    criadoEm: '2026-01-01T08:00:00Z',
  },
  erroDeAcesso: null,
  entrar: async () => {},
  sair: async () => {},
};

/** Sessão falsa e catálogo já em cache: nada aqui chega ao servidor. */
export function BalcaoDeExemplo({ children }: { children: ReactNode }) {
  const [cache] = useState(() => {
    const cliente = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });
    // As duas chaves que o balcão usa: o catálogo todo, e a procura vazia.
    cliente.setQueryData(chavesDeProdutos.lista({ ativos: true, pagina: 0, tamanho: 200 }), PAGINA);
    cliente.setQueryData(
      chavesDeProdutos.lista({ procura: '', ativos: true, pagina: 0, tamanho: 50 }),
      PAGINA,
    );
    return cliente;
  });

  return (
    <QueryClientProvider client={cache}>
      <ContextoDeSessao.Provider value={SESSAO}>{children}</ContextoDeSessao.Provider>
    </QueryClientProvider>
  );
}
