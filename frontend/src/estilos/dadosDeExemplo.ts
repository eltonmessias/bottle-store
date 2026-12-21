/**
 * Uma loja inventada, para se poder olhar para a aplicação.
 *
 * Os ecrãs todos vivem atrás do login, e o login é da pessoa que tem a loja.
 * Sem isto, afinar a interface no telemóvel era mexer em CSS às escuras e
 * pedir a alguém que fosse ver — medir espaçamentos a olho, em código, não é
 * medir.
 *
 * Nada aqui chega ao servidor: as respostas são inventadas e entregues no
 * sítio onde o `supabase-js` faria o pedido. Só existe em desenvolvimento.
 *
 * Os filtros não são respeitados de propósito — procurar, paginar ou mudar de
 * dia devolve sempre a mesma lista. Isto serve para ver a forma dos ecrãs,
 * não para imitar a base de dados.
 */

import type {
  Categoria,
  Cliente,
  DividaDoCliente,
  LinhaDeStock,
  MovimentoDeStock,
  NivelDeVenda,
  Pagina,
  Perfil,
  Produto,
  ProdutoMaisVendido,
  RelatorioDiario,
  ResumoDeVendas,
  SessaoDeCaixa,
  ValorDoStock,
  Venda,
  VendaFiada,
} from '../types/dominio';

/**
 * Um id com a forma de um UUID.
 *
 * Não é capricho: o encaminhador do `api.ts` reconhece o id no caminho por um
 * `/[0-9a-f-]{8,}/`, e com ids curtos como `u1` o caminho não era reconhecido
 * — `PUT /profiles/u1/password` não batia com nenhuma rota. O exemplo tem de
 * usar ids da forma dos verdadeiros, senão testa um caminho que não existe.
 */
function id(prefixo: string, numero: number): string {
  const fim = String(numero).padStart(4, '0');
  return `${prefixo}0000-0000-4000-8000-00000000${fim}`;
}

function pagina<T>(conteudo: T[]): Pagina<T> {
  return { conteudo, pagina: 0, tamanho: 50, total: conteudo.length, totalPaginas: 1 };
}

/** Uma data a tantos dias de hoje, para os ecrãs não abrirem vazios. */
function dia(atras: number, hora = '14:30'): string {
  const data = new Date();
  data.setDate(data.getDate() - atras);
  return `${data.toISOString().slice(0, 10)}T${hora}:00.000Z`;
}

function soData(atras: number): string {
  const data = new Date();
  data.setDate(data.getDate() - atras);
  return data.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------- produtos

function produto(
  idDoProduto: string,
  nome: string,
  categoria: string,
  unidadeBase: string,
  stock: number,
  stockMinimo: number,
  niveis: [string, number, number, number][],
): Produto {
  return {
    id: idDoProduto,
    nome,
    categoriaId: id('bbbb', categoria.length),
    categoriaNome: categoria,
    unidadeBase,
    stockInicial: stock,
    stockMinimo,
    ativo: true,
    stockAtual: stock,
    abaixoDoMinimo: stock < stockMinimo,
    niveis: niveis.map(([nomeNivel, fatorBase, precoCompra, precoVenda], indice) => ({
      id: `${idDoProduto}-n${indice}`,
      nome: nomeNivel,
      fatorBase,
      precoCompra,
      precoVenda,
      ordem: indice + 1,
    })),
  };
}

/**
 * A loja inventada, construída à chamada.
 *
 * Nada disto está em constantes no topo do módulo, e é de propósito: o
 * Rollup não consegue provar que `produto(...)` ou um `.reduce` no topo não
 * têm efeitos, por isso guardava o módulo inteiro na build de produção. O
 * catálogo de estilos desaparece da build e este ficheiro não desaparecia —
 * eram vendas e clientes inventados a viajar para o telemóvel da loja.
 *
 * Dentro de uma função o módulo não faz nada ao ser carregado, e sai da
 * build com a rota que o usa.
 */
function construir(): { EU: Perfil; RESPOSTAS: Record<string, unknown> } {
  const PRODUTOS: Produto[] = [
    produto(id('aaaa', 1), '2M 550ml', 'Cervejas', 'garrafa', 312, 48, [
      ['Garrafa', 1, 68, 90],
      ['Caixa', 24, 1632, 2000],
    ]),
    produto(id('aaaa', 2), 'Laurentina Preta 550ml', 'Cervejas', 'garrafa', 3, 24, [
      ['Garrafa', 1, 72, 95],
      ['Caixa', 24, 1728, 2150],
    ]),
    produto(id('aaaa', 3), 'Manica 550ml', 'Cervejas', 'garrafa', 0, 24, [
      ['Garrafa', 1, 68, 90],
      ['Caixa', 24, 1632, 2000],
    ]),
    produto(id('aaaa', 4), 'Coca-Cola 500ml', 'Refrigerantes', 'garrafa', 96, 24, [
      ['Garrafa', 1, 42, 60],
      ['Pack', 6, 252, 340],
    ]),
    produto(id('aaaa', 5), 'Tipo Tinto 1L', 'Vinhos', 'garrafa', 41, 12, [
      ['Garrafa', 1, 320, 450],
    ]),
    produto(id('aaaa', 6), 'Cigarros SM', 'Tabaco', 'unidade', 740, 200, [
      ['Unidade', 1, 7, 10],
      ['Maço', 20, 140, 180],
    ]),
    produto(id('aaaa', 7), 'Água Namaacha 1.5L', 'Águas', 'garrafa', 58, 24, [
      ['Garrafa', 1, 34, 50],
      ['Caixa', 12, 408, 540],
    ]),
    produto(id('aaaa', 8), 'Whisky Jameson 750ml', 'Espirituosas', 'garrafa', 7, 4, [
      ['Dose', 0.05, 140, 250],
      ['Garrafa', 1, 2800, 3900],
    ]),
  ];

  const CATEGORIAS: Categoria[] = [
    { id: id('bbbb', 8), nome: 'Cervejas' },
    { id: id('bbbb', 13), nome: 'Refrigerantes' },
    { id: id('bbbb', 6), nome: 'Vinhos' },
    { id: id('bbbb', 6), nome: 'Tabaco' },
    { id: id('bbbb', 5), nome: 'Águas' },
    { id: id('bbbb', 12), nome: 'Espirituosas' },
  ];

  const STOCK: LinhaDeStock[] = PRODUTOS.map((p) => ({
    produtoId: p.id,
    nome: p.nome,
    unidadeBase: p.unidadeBase,
    stock: p.stockAtual,
    stockMinimo: p.stockMinimo,
    abaixoDoMinimo: p.abaixoDoMinimo,
    ativo: p.ativo,
  }));

  const MOVIMENTOS: MovimentoDeStock[] = [
    {
      id: id('eeee', 4),
      produtoId: id('aaaa', 1),
      tipo: 'ajuste',
      qtdBase: -4,
      vendaId: null,
      nota: 'Partidas na arrumação',
      criadoEm: dia(0, '11:05'),
      stockAtual: 312,
    },
    {
      id: id('eeee', 3),
      produtoId: id('aaaa', 1),
      tipo: 'venda',
      qtdBase: -24,
      vendaId: id('ffff', 1),
      nota: null,
      criadoEm: dia(1, '18:42'),
      stockAtual: 316,
    },
    {
      id: id('eeee', 2),
      produtoId: id('aaaa', 1),
      tipo: 'entrada',
      qtdBase: 240,
      vendaId: null,
      nota: '10 caixas do fornecedor',
      criadoEm: dia(6, '09:15'),
      stockAtual: 340,
    },
    {
      id: id('eeee', 1),
      produtoId: id('aaaa', 1),
      tipo: 'abertura',
      qtdBase: 100,
      vendaId: null,
      nota: 'Stock do dia em que a loja entrou na app',
      criadoEm: dia(21, '08:00'),
      stockAtual: 100,
    },
  ];

  // ------------------------------------------------------------------- vendas

  function venda(
    idDaVenda: string,
    atras: number,
    hora: string,
    forma: Venda['formaPagamento'],
    formaNome: string,
    linhas: [string, string, string, number, number, number][],
    estado: Venda['estado'] = 'ativa',
    cliente: [string, string] | null = null,
  ): Venda {
    const itens = linhas.map(
      ([itemId, produtoNome, nivelNome, quantidade, precoVenda, precoCompra], indice) => ({
        id: itemId,
        produtoId: id('aaaa', indice + 1),
        produtoNome,
        nivelId: id('abdf', indice),
        nivelNome,
        fatorBase: 1,
        quantidade,
        precoVenda,
        precoCompra,
        totalLinha: quantidade * precoVenda,
        lucroLinha: quantidade * (precoVenda - precoCompra),
      }),
    );
    const subtotal = itens.reduce((soma, item) => soma + item.totalLinha, 0);
    const arredondado = Math.ceil(subtotal / 500) * 500;
    return {
      id: idDaVenda,
      subtotal,
      desconto: 0,
      total: subtotal,
      formaPagamento: forma,
      formaPagamentoNome: formaNome,
      clienteId: cliente?.[0] ?? null,
      clienteNome: cliente?.[1] ?? null,
      valorRecebido: forma === 'dinheiro' ? arredondado : null,
      troco: forma === 'dinheiro' ? arredondado - subtotal : 0,
      estado,
      lucro: itens.reduce((soma, item) => soma + item.lucroLinha, 0),
      criadoPor: 'Balcão de exemplo',
      criadoEm: dia(atras, hora),
      itens,
    };
  }

  const VENDAS: Venda[] = [
    venda(id('ffff', 1), 0, '19:40', 'dinheiro', 'Dinheiro', [
      [id('abcd', 1), '2M 550ml', 'Caixa', 1, 2000, 1632],
      [id('abcd', 2), 'Cigarros SM', 'Maço', 2, 180, 140],
    ]),
    venda(id('ffff', 2), 0, '18:12', 'mpesa', 'M-Pesa', [
      [id('abcd', 3), 'Coca-Cola 500ml', 'Pack', 3, 340, 252],
    ]),
    venda(
      id('ffff', 3),
      0,
      '17:05',
      'fiado',
      'Fiado',
      [[id('abcd', 4), 'Whisky Jameson 750ml', 'Garrafa', 1, 3900, 2800]],
      'ativa',
      [id('cccc', 1), 'Sr. Alberto'],
    ),
    venda(id('ffff', 4), 0, '15:48', 'dinheiro', 'Dinheiro', [
      [id('abcd', 5), 'Laurentina Preta 550ml', 'Garrafa', 4, 95, 72],
    ]),
    venda(
      id('ffff', 5),
      0,
      '14:20',
      'emola',
      'e-Mola',
      [[id('abcd', 6), 'Água Namaacha 1.5L', 'Caixa', 2, 540, 408]],
      'cancelada',
    ),
    venda(id('ffff', 6), 1, '20:10', 'cartao', 'Cartão', [
      [id('abcd', 7), 'Tipo Tinto 1L', 'Garrafa', 2, 450, 320],
    ]),
  ];

  const RESUMO: ResumoDeVendas = {
    vendas: 5,
    recebido: VENDAS.filter((v) => v.estado === 'ativa').reduce((soma, v) => soma + v.total, 0),
    vendaMedia: 1480,
    canceladas: 1,
  };

  // --------------------------------------------------------- clientes e fiado

  const CLIENTES: Cliente[] = [
    {
      id: id('cccc', 1),
      nome: 'Sr. Alberto',
      telefone: '84 123 4567',
      nota: 'Leva sempre ao sábado',
      ativo: true,
      criadoEm: dia(120),
    },
    {
      id: id('cccc', 2),
      nome: 'Dona Fátima',
      telefone: '82 765 4321',
      nota: null,
      ativo: true,
      criadoEm: dia(80),
    },
    {
      id: id('cccc', 3),
      nome: 'Barraca do Zito',
      telefone: null,
      nota: null,
      ativo: true,
      criadoEm: dia(40),
    },
    {
      id: id('cccc', 4),
      nome: 'Sr. Chissano',
      telefone: '86 222 1111',
      nota: 'Já não aparece',
      ativo: false,
      criadoEm: dia(300),
    },
  ];

  const DIVIDAS: DividaDoCliente[] = [
    {
      clienteId: id('cccc', 1),
      nome: 'Sr. Alberto',
      telefone: '84 123 4567',
      emDivida: 6400,
      vendas: 3,
      maisAntiga: dia(26),
    },
    {
      clienteId: id('cccc', 2),
      nome: 'Dona Fátima',
      telefone: '82 765 4321',
      emDivida: 1250,
      vendas: 1,
      maisAntiga: dia(4),
    },
  ];

  const VENDAS_FIADAS: VendaFiada[] = [
    {
      vendaId: id('ffff', 3),
      vendidaEm: dia(26),
      total: 3900,
      recebido: 1500,
      emDivida: 2400,
      recebimentos: [
        {
          id: id('abce', 1),
          vendaId: id('ffff', 3),
          valor: 1500,
          formaPagamento: 'dinheiro',
          formaPagamentoNome: 'Dinheiro',
          nota: 'Entregou no sábado',
          criadoPor: 'Balcão de exemplo',
          criadoEm: dia(12),
        },
      ],
    },
    {
      vendaId: id('ffff', 7),
      vendidaEm: dia(9),
      total: 4000,
      recebido: 0,
      emDivida: 4000,
      recebimentos: [],
    },
  ];

  // --------------------------------------------------------------- relatórios

  const RELATORIO: RelatorioDiario = {
    de: soData(6),
    ate: soData(0),
    // [dias atrás, vendas, receita, desconto, lucro]
    dias: (
      [
        [6, 14, 12400, 0, 2100],
        [5, 11, 9800, 150, 1650],
        [4, 18, 16500, 0, 2850],
        [3, 9, 7200, 0, 1200],
        [2, 21, 19400, 300, 3300],
        [1, 16, 14100, 0, 2400],
        [0, 12, 10600, 50, 1800],
      ] as const
    ).map(([atras, vendas, receita, desconto, lucro]) => ({
      dia: soData(atras),
      vendas,
      receita,
      desconto,
      lucro,
    })),
    totais: { vendas: 101, receita: 90000, desconto: 500, lucro: 15300 },
    porFormaPagamento: [
      { formaPagamento: 'mpesa', nome: 'M-Pesa', vendas: 48, receita: 42800 },
      { formaPagamento: 'dinheiro', nome: 'Dinheiro', vendas: 36, receita: 31600 },
      { formaPagamento: 'fiado', nome: 'Fiado', vendas: 9, receita: 9800 },
      { formaPagamento: 'emola', nome: 'e-Mola', vendas: 5, receita: 3900 },
      { formaPagamento: 'cartao', nome: 'Cartão', vendas: 3, receita: 1900 },
    ],
  };

  // [unidades base, receita, lucro, vendas], um por produto do topo.
  const NUMEROS_DO_TOPO = [
    [840, 75600, 18480, 62],
    [612, 58140, 14076, 48],
    [480, 28800, 8640, 39],
    [365, 21900, 5475, 27],
    [240, 14400, 3600, 19],
    [96, 9600, 2880, 11],
  ] as const;

  const MAIS_VENDIDOS: ProdutoMaisVendido[] = PRODUTOS.slice(0, NUMEROS_DO_TOPO.length).map(
    (p, indice) => {
      const [unidadesBase, receita, lucro, vendas] =
        NUMEROS_DO_TOPO[indice] ?? ([0, 0, 0, 0] as const);
      return {
        produtoId: p.id,
        nome: p.nome,
        unidadeBase: p.unidadeBase,
        unidadesBase,
        receita,
        lucro,
        vendas,
      };
    },
  );

  /** O nível mais pequeno, que é o que vale uma unidade base. */
  function nivelBase(p: Produto): NivelDeVenda {
    const nivel = p.niveis[0];
    if (!nivel) {
      throw new Error(`O produto ${p.nome} do exemplo ficou sem níveis.`);
    }
    return nivel;
  }

  /*
   * O relatorio completo da loja inventada. Os numeros saem dos produtos
   * acima, para o ecra nao mostrar contas que nao fecham: a soma dos
   * produtos tem de dar o bruto, como na loja a serio.
   */
  const PRODUTOS_VENDIDOS = PRODUTOS.slice(0, 6).map((produto, indice) => {
    const base = nivelBase(produto);
    const quantidade = [312, 168, 96, 72, 48, 24][indice] ?? 24;
    const receita = quantidade * base.precoVenda;
    const custo = quantidade * base.precoCompra;
    return {
      produtoId: produto.id,
      nome: produto.nome,
      unidadeBase: produto.unidadeBase,
      categoriaNome: produto.categoriaNome ?? 'Sem categoria',
      quantidade,
      vendas: Math.max(Math.round(quantidade / 8), 1),
      receita,
      custo,
      lucro: receita - custo,
      niveis: produto.niveis.map((nivel, ordem) => ({
        nome: nivel.nome,
        quantidade: ordem === 0 ? Math.round(quantidade / 2) : Math.round(quantidade / 24),
      })),
    };
  });

  const BRUTO = PRODUTOS_VENDIDOS.reduce((soma, p) => soma + p.receita, 0);
  const CUSTO = PRODUTOS_VENDIDOS.reduce((soma, p) => soma + p.custo, 0);
  const DESCONTO = 1250;
  const QUANTAS_VENDAS = 148;

  const CATEGORIAS_VENDIDAS = [...new Set(PRODUTOS_VENDIDOS.map((p) => p.categoriaNome))].map(
    (nome) => {
      const dela = PRODUTOS_VENDIDOS.filter((p) => p.categoriaNome === nome);
      return {
        nome,
        produtos: dela.length,
        quantidade: dela.reduce((soma, p) => soma + p.quantidade, 0),
        receita: dela.reduce((soma, p) => soma + p.receita, 0),
        lucro: dela.reduce((soma, p) => soma + p.lucro, 0),
      };
    },
  );

  const RELATORIO_COMPLETO = {
    periodo: { de: soData(6), ate: soData(0), dias: 7 },
    totais: {
      vendas: QUANTAS_VENDAS,
      unidades: PRODUTOS_VENDIDOS.reduce((soma, p) => soma + p.quantidade, 0),
      linhas: 214,
      bruto: BRUTO,
      desconto: DESCONTO,
      liquido: BRUTO - DESCONTO,
      custo: CUSTO,
      lucro: BRUTO - DESCONTO - CUSTO,
      ticketMedio: Math.round(((BRUTO - DESCONTO) / QUANTAS_VENDAS) * 100) / 100,
    },
    anterior: {
      de: soData(13),
      ate: soData(7),
      vendas: 131,
      liquido: Math.round((BRUTO - DESCONTO) * 0.88),
      lucro: Math.round((BRUTO - DESCONTO - CUSTO) * 0.84),
    },
    canceladas: { vendas: 2, valor: 1640 },
    produtos: PRODUTOS_VENDIDOS,
    porCategoria: CATEGORIAS_VENDIDAS.sort((a, b) => b.receita - a.receita),
    porHora: [9, 10, 11, 12, 15, 16, 17, 18, 19, 20, 21].map((hora, indice) => ({
      hora,
      vendas: [6, 9, 12, 15, 11, 14, 18, 22, 19, 14, 8][indice] ?? 5,
      liquido: ([6, 9, 12, 15, 11, 14, 18, 22, 19, 14, 8][indice] ?? 5) * 740,
    })),
    porPessoa: [
      {
        utilizadorId: id('dddd', 1),
        nome: 'Balcão de exemplo',
        vendas: 64,
        liquido: 41200,
        desconto: 600,
      },
      { utilizadorId: id('dddd', 2), nome: 'Elsa', vendas: 51, liquido: 33800, desconto: 450 },
      { utilizadorId: id('dddd', 3), nome: 'Jorge', vendas: 33, liquido: 19900, desconto: 200 },
    ],
  };

  const VALOR_DO_STOCK: ValorDoStock = {
    totalDeCusto: PRODUTOS.reduce((soma, p) => soma + p.stockAtual * nivelBase(p).precoCompra, 0),
    totalDeVenda: PRODUTOS.reduce((soma, p) => soma + p.stockAtual * nivelBase(p).precoVenda, 0),
    produtos: pagina(
      PRODUTOS.map((p) => ({
        produtoId: p.id,
        nome: p.nome,
        unidadeBase: p.unidadeBase,
        stock: p.stockAtual,
        custoUnitario: nivelBase(p).precoCompra,
        vendaUnitaria: nivelBase(p).precoVenda,
        valorDeCusto: p.stockAtual * nivelBase(p).precoCompra,
        valorDeVenda: p.stockAtual * nivelBase(p).precoVenda,
      })),
    ),
  };

  // ------------------------------------------------------------ caixa e gente

  const CAIXA: SessaoDeCaixa = {
    id: id('abcf', 1),
    estado: 'aberta',
    abertaPor: 'Balcão de exemplo',
    abertaEm: dia(0, '08:00'),
    expiraEm: dia(0, '20:00'),
    fechadaPor: null,
    fechadaEm: null,
    nota: 'Turno da tarde',
    fundo: 500,
    esperado: 8420,
    contado: null,
    diferenca: null,
  };

  /*
   * Turnos ja fechados, com o acerto de cada um: um que bateu certo, um com
   * falta, um com sobra e um fechado sem contar. Os quatro casos que o ecra
   * tem de saber desenhar.
   */
  const TURNOS = [
    {
      id: id('abcf', 2),
      estado: 'fechada',
      abertaEm: dia(1, '08:00'),
      fechadaEm: dia(1, '20:00'),
      nota: null,
      vendas: 41,
      total: 18400,
      fundo: 500,
      esperado: 12900,
      contado: 12900,
      diferenca: 0,
    },
    {
      id: id('abcf', 3),
      estado: 'fechada',
      abertaEm: dia(2, '08:00'),
      fechadaEm: dia(2, '20:00'),
      nota: 'troco mal dado de manha',
      vendas: 38,
      total: 16100,
      fundo: 500,
      esperado: 11450,
      contado: 11300,
      diferenca: -150,
    },
    {
      id: id('abcf', 4),
      estado: 'fechada',
      abertaEm: dia(3, '08:00'),
      fechadaEm: dia(3, '20:00'),
      nota: 'apareceram 50 a mais',
      vendas: 29,
      total: 9800,
      fundo: 500,
      esperado: 7300,
      contado: 7350,
      diferenca: 50,
    },
    {
      id: id('abcf', 5),
      estado: 'fechada',
      abertaEm: dia(4, '08:00'),
      fechadaEm: dia(4, '20:00'),
      nota: null,
      vendas: 33,
      total: 12200,
      fundo: 500,
      esperado: 9100,
      contado: null,
      diferenca: null,
    },
  ];

  const EU: Perfil = {
    id: id('dddd', 1),
    nome: 'Balcão de exemplo',
    loja: { id: id('eeef', 1), nome: 'Big Brother' },
    papel: 'dono',
    dono: true,
    ativo: true,
    criadoEm: dia(365),
  };

  const PERFIS: Perfil[] = [
    EU,
    {
      id: id('dddd', 2),
      nome: 'Elsa',
      papel: 'gerente',
      dono: false,
      ativo: true,
      criadoEm: dia(200),
    },
    {
      id: id('dddd', 3),
      nome: 'Jorge',
      papel: 'caixa',
      dono: false,
      ativo: true,
      criadoEm: dia(90),
    },
    {
      id: id('dddd', 4),
      nome: 'Paulo',
      papel: 'caixa',
      dono: false,
      ativo: false,
      criadoEm: dia(400),
    },
  ];

  /** O que cada função do Supabase devolve nesta loja inventada. */
  const RESPOSTAS: Record<string, unknown> = {
    eu: EU,
    listar_produtos: pagina(PRODUTOS),
    produto_por_id: PRODUTOS[0],
    listar_categorias: pagina(CATEGORIAS),
    listar_clientes: pagina(CLIENTES),
    cliente_por_id: CLIENTES[0],
    listar_vendas: pagina(VENDAS),
    venda_por_id: VENDAS[0],
    resumo_de_vendas: RESUMO,
    listar_stock: pagina(STOCK),
    movimentos_do_produto: pagina(MOVIMENTOS),
    dividas: DIVIDAS,
    divida_do_cliente: VENDAS_FIADAS,
    relatorio_diario: RELATORIO,
    relatorio_completo: RELATORIO_COMPLETO,
    produtos_mais_vendidos: MAIS_VENDIDOS,
    valor_do_stock: VALOR_DO_STOCK,
    sessao_de_caixa: CAIXA,
    historico_de_caixa: TURNOS,
    listar_perfis: pagina(PERFIS),
  };

  return { EU, RESPOSTAS };
}

let feita: { EU: Perfil; RESPOSTAS: Record<string, unknown> } | null = null;

/** A loja de exemplo, construída uma vez. */
export function lojaDeExemplo(): { EU: Perfil; RESPOSTAS: Record<string, unknown> } {
  feita ??= construir();
  return feita;
}
