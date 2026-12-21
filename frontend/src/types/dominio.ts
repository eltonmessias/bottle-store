/**
 * Tipos do domínio, iguais aos DTOs da API.
 *
 * Os valores monetários e as quantidades chegam como `number` (o Postgres
 * `numeric` vai em JSON como número). Formatar passa sempre por `formatMT`.
 */

export type Papel = 'dono' | 'gerente' | 'caixa';

/** 'fiado' é levar agora e pagar depois: a venda fica, o dinheiro é que não. */
export type FormaPagamento = 'dinheiro' | 'mpesa' | 'emola' | 'cartao' | 'fiado';

/** O que se pode usar para pagar uma dívida — fiado não paga fiado. */
export type FormaDeRecebimento = Exclude<FormaPagamento, 'fiado'>;

export type EstadoVenda = 'ativa' | 'cancelada';

export type TipoMovimento = 'abertura' | 'entrada' | 'venda' | 'devolucao' | 'ajuste';

/**
 * Como está a caixa.
 *
 * 'expirada' é diferente de 'fechada': passou a hora e ninguém a fechou,
 * por isso o dono ainda lhe pode dar mais horas. Uma caixa fechada à mão
 * não se estica — abre-se outra.
 */
export type EstadoDaCaixa = 'aberta' | 'expirada' | 'fechada';

/** A janela em que o caixa e o gerente podem trabalhar. */
export interface SessaoDeCaixa {
  id: string | null;
  estado: EstadoDaCaixa;
  abertaPor: string | null;
  abertaEm: string | null;
  /** A hora a que se fecha por si. Nulo quando não há caixa. */
  expiraEm: string | null;
  fechadaPor: string | null;
  fechadaEm: string | null;
  nota: string | null;
  /** O que ficou na gaveta para trocos, ao abrir. */
  fundo: number;
  /**
   * O que devia estar na gaveta: fundo, mais as vendas em dinheiro do turno,
   * mais o fiado pago em dinheiro durante ele. O M-Pesa não entra — não vai
   * para a gaveta.
   *
   * Num turno fechado é o número gravado no fecho, não um recalculado: uma
   * venda cancelada depois não pode mudar um acerto já assinado.
   */
  esperado: number;
  /** O que foi contado ao fechar. `null` é "fechou-se sem contar". */
  contado: number | null;
  /** Contado menos esperado. Negativo é falta. */
  diferenca: number | null;
}

/** Um turno de caixa já passado, na lista do histórico. */
export interface TurnoDeCaixa {
  id: string;
  estado: EstadoDaCaixa;
  abertaEm: string;
  fechadaEm: string | null;
  nota: string | null;
  vendas: number;
  total: number;
  fundo: number;
  esperado: number;
  contado: number | null;
  diferenca: number | null;
}

/** Envelope de todas as listagens da API. */
export interface Pagina<T> {
  conteudo: T[];
  pagina: number;
  tamanho: number;
  total: number;
  totalPaginas: number;
}

/** Corpo de qualquer resposta de erro da API. */
export interface ErroDaApi {
  codigo: string;
  mensagem: string;
  detalhes?: Record<string, string> | unknown;
}

export interface Perfil {
  id: string;
  nome: string;
  papel: Papel;
  /**
   * A loja a que esta conta pertence. O `eu()` sempre a mandou junto — para
   * poupar um pedido só para ir buscar o nome — e o frontend deitava-a fora.
   * É opcional porque uma conta sem linha na loja não chega a ter nenhuma.
   */
  loja?: { id: string; nome: string };
  dono: boolean;
  /** Falso quando o dono lhe retirou a entrada na loja. */
  ativo: boolean;
  criadoEm: string;
}

export interface Categoria {
  id: string;
  nome: string;
}

/** Um nível de venda: Caixa, Maço, Unidade. */
export interface NivelDeVenda {
  id: string;
  nome: string;
  /** Quantas unidades base vale 1 deste nível. */
  fatorBase: number;
  precoCompra: number;
  precoVenda: number;
  ordem: number;
}

export interface Produto {
  id: string;
  nome: string;
  categoriaId: string | null;
  categoriaNome: string | null;
  unidadeBase: string;
  stockInicial: number;
  stockMinimo: number;
  ativo: boolean;
  /** Calculado pelo ledger; nunca um campo editável. */
  stockAtual: number;
  abaixoDoMinimo: boolean;
  niveis: NivelDeVenda[];
}

export interface LinhaDeStock {
  produtoId: string;
  nome: string;
  unidadeBase: string;
  stock: number;
  stockMinimo: number;
  abaixoDoMinimo: boolean;
  ativo: boolean;
}

export interface MovimentoDeStock {
  id: string;
  produtoId: string;
  tipo: TipoMovimento;
  /** Em unidades base, com sinal: positivo entra, negativo sai. */
  qtdBase: number;
  vendaId: string | null;
  nota: string | null;
  criadoEm: string;
  stockAtual: number | null;
}

export interface ItemDaVenda {
  id: string;
  produtoId: string;
  produtoNome: string;
  nivelId: string | null;
  nivelNome: string;
  fatorBase: number;
  quantidade: number;
  /** Preços copiados no momento da venda. */
  precoVenda: number;
  precoCompra: number;
  totalLinha: number;
  lucroLinha: number;
}

export interface Venda {
  id: string;
  subtotal: number;
  desconto: number;
  total: number;
  formaPagamento: FormaPagamento;
  formaPagamentoNome: string;
  clienteId?: string | null;
  clienteNome?: string | null;
  valorRecebido: number | null;
  troco: number;
  estado: EstadoVenda;
  lucro: number;
  criadoPor: string | null;
  criadoEm: string;
  itens: ItemDaVenda[];
}

// --------------------------------------------------------------- relatórios

export interface DiaDeVendas {
  dia: string;
  vendas: number;
  receita: number;
  desconto: number;
  lucro: number;
}

export interface ReceitaPorForma {
  formaPagamento: FormaPagamento;
  nome: string;
  vendas: number;
  receita: number;
}

export interface RelatorioDiario {
  de: string;
  ate: string;
  dias: DiaDeVendas[];
  totais: { vendas: number; receita: number; desconto: number; lucro: number };
  porFormaPagamento: ReceitaPorForma[];
}

export interface ProdutoMaisVendido {
  produtoId: string;
  nome: string;
  unidadeBase: string;
  unidadesBase: number;
  receita: number;
  lucro: number;
  vendas: number;
}

/**
 * O relatório por onde se vê tudo o que o período deu.
 *
 * Conta **mercadoria que saiu**: todas as vendas concluídas, fiado incluído,
 * no dia em que saíram da loja. O `RelatorioDiario` conta outra coisa —
 * **dinheiro que entrou** — e os dois não batem certo de propósito. A
 * diferença entre vender e receber é o fiado por saldar.
 */
export interface RelatorioCompleto {
  periodo: { de: string; ate: string; dias: number };
  totais: TotaisDoPeriodo;
  anterior: { de: string; ate: string; vendas: number; liquido: number; lucro: number };
  canceladas: { vendas: number; valor: number };
  produtos: ProdutoVendido[];
  porCategoria: CategoriaVendida[];
  porHora: { hora: number; vendas: number; liquido: number }[];
  porPessoa: {
    utilizadorId: string | null;
    nome: string;
    vendas: number;
    liquido: number;
    desconto: number;
  }[];
}

export interface TotaisDoPeriodo {
  vendas: number;
  /** Em unidades base: a única medida comparável entre níveis. */
  unidades: number;
  linhas: number;
  /** A soma das linhas, antes do desconto da venda. */
  bruto: number;
  desconto: number;
  /** O que o cliente pagou: bruto menos desconto. */
  liquido: number;
  custo: number;
  lucro: number;
  ticketMedio: number;
}

export interface ProdutoVendido {
  produtoId: string;
  nome: string;
  unidadeBase: string;
  categoriaNome: string;
  /** Em unidades base. */
  quantidade: number;
  vendas: number;
  /**
   * A soma das linhas. O desconto da venda não se reparte pelos produtos —
   * não há forma justa de o fazer — por isso a soma das receitas dá o bruto
   * do período e não o líquido.
   */
  receita: number;
  custo: number;
  lucro: number;
  niveis: { nome: string; quantidade: number }[];
}

export interface CategoriaVendida {
  nome: string;
  produtos: number;
  quantidade: number;
  receita: number;
  lucro: number;
}

export interface ProdutoEmStock {
  produtoId: string;
  nome: string;
  unidadeBase: string;
  stock: number;
  custoUnitario: number;
  vendaUnitaria: number;
  valorDeCusto: number;
  valorDeVenda: number;
}

export interface ValorDoStock {
  totalDeCusto: number;
  totalDeVenda: number;
  produtos: Pagina<ProdutoEmStock>;
}

// ------------------------------------------------------------------- pedidos

export interface NivelParaGravar {
  id?: string;
  nome: string;
  fatorBase: number;
  precoCompra: number;
  precoVenda: number;
  ordem?: number;
}

export interface ProdutoParaGravar {
  nome: string;
  categoriaId?: string | null;
  unidadeBase: string;
  stockInicial?: number;
  stockMinimo?: number;
  niveis: NivelParaGravar[];
}

export interface MovimentoParaGravar {
  /** Gerado no cliente: reenviar o mesmo id nunca duplica. */
  id: string;
  produtoId: string;
  tipo: 'entrada' | 'ajuste';
  nivelId?: string | null;
  quantidade: number;
  nota?: string | null;
}

export interface ItemParaVender {
  produtoId: string;
  nivelId: string;
  quantidade: number;
}

export interface VendaParaGravar {
  /** Gerado no cliente: reenviar o mesmo id nunca duplica. */
  id: string;
  /**
   * A hora a que a venda foi feita ao balcão, em ISO.
   *
   * Vai no pedido porque uma venda sem rede pode esperar horas na fila, e o
   * servidor só sabe a hora a que ela chegou. Sem isto, a venda de sexta à
   * noite que sobe no sábado conta no sábado — a sexta a menos, o sábado a
   * mais, e o relatório por hora errado.
   *
   * O servidor não acredita nela cegamente: fora de uma janela razoável usa
   * a hora dele (ver `hora_da_venda` no SQL).
   */
  vendidaEm?: string;
  itens: ItemParaVender[];
  desconto: number;
  formaPagamento: FormaPagamento;
  valorRecebido?: number | null;
  /** Quem fica a dever. Obrigatório no fiado. */
  clienteId?: string | null;
}

/** Uma venda fiada e o que dela já se recebeu. */
export interface VendaFiada {
  vendaId: string;
  vendidaEm: string;
  total: number;
  recebido: number;
  emDivida: number;
  recebimentos: Recebimento[];
}

export interface Recebimento {
  id: string;
  vendaId: string;
  valor: number;
  formaPagamento: FormaDeRecebimento;
  formaPagamentoNome: string;
  nota: string | null;
  criadoPor: string | null;
  criadoEm: string;
}

/** Quanto um cliente deve, ao todo. */
export interface DividaDoCliente {
  clienteId: string;
  nome: string;
  telefone: string | null;
  emDivida: number;
  vendas: number;
  maisAntiga: string;
}

/** Os números do período inteiro, não os da página que está no ecrã. */
export interface ResumoDeVendas {
  vendas: number;
  recebido: number;
  vendaMedia: number;
  canceladas: number;
}

/** Quem compra na loja. Nunca se apaga: as vendas dele continuam de pé. */
export interface Cliente {
  id: string;
  nome: string;
  telefone: string | null;
  nota: string | null;
  ativo: boolean;
  criadoEm: string;
}

export interface ClienteParaGravar {
  nome: string;
  telefone?: string;
  nota?: string;
}
