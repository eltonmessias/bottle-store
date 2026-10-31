import type { Papel } from '../../types/dominio';

/**
 * Quem pode o quê, numa tabela só.
 *
 * Isto não é segurança: é para não mostrar a ninguém botões que lhe vão ser
 * recusados. A decisão vale sempre no backend, que verifica o papel a cada
 * pedido — aqui apenas se evita oferecer o que não se pode fazer.
 */

export type Permissao =
  /** O balcão: procurar produto e registar a venda. */
  | 'balcao'
  /** O histórico de vendas e os recibos. */
  | 'vendas'
  /** O catálogo: criar, editar e desativar produtos e categorias. */
  | 'catalogo'
  /** O stock e as entradas de mercadoria. */
  | 'stock'
  /** Quem compra na loja. */
  | 'clientes'
  /** Dívidas por receber e os recebimentos. */
  | 'fiado'
  /** Receita, lucro e exportações. */
  | 'relatorios'
  /** Quem tem acesso à loja e com que papel. */
  | 'utilizadores'
  /** Anular uma venda já registada. */
  | 'cancelarVenda'
  /** Abrir, esticar e fechar a caixa. Só o dono: é nisso que ela consiste. */
  | 'caixa';

const DO_BALCAO: Permissao[] = [
  'balcao',
  'vendas',
  'catalogo',
  'stock',
  'clientes',
  'fiado',
  'cancelarVenda',
];

const PERMISSOES: Record<Papel, Permissao[]> = {
  dono: [...DO_BALCAO, 'relatorios', 'utilizadores', 'caixa'],
  gerente: DO_BALCAO,
  caixa: ['balcao'],
};

/** Os papéis como se dizem, e o que cada um quer dizer na prática. */
export const PAPEIS: { valor: Papel; nome: string; explicacao: string }[] = [
  {
    valor: 'dono',
    nome: 'Dono',
    explicacao: 'Faz tudo: também vê os relatórios e decide quem entra na loja.',
  },
  {
    valor: 'gerente',
    nome: 'Gerente',
    explicacao: 'Balcão, produtos, stock e cancelamentos. Não vê relatórios.',
  },
  {
    valor: 'caixa',
    nome: 'Caixa',
    explicacao: 'Só o balcão: procura o produto e regista a venda.',
  },
];

/** O papel como se escreve no ecrã. */
export function nomeDoPapel(papel: Papel): string {
  return PAPEIS.find((entrada) => entrada.valor === papel)?.nome ?? papel;
}

/** Este papel pode fazer isto? Sem papel — sem sessão — não pode nada. */
export function pode(papel: Papel | undefined | null, permissao: Permissao): boolean {
  return papel ? PERMISSOES[papel].includes(permissao) : false;
}
