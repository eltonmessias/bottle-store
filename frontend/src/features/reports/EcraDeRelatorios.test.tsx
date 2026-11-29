import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RelatorioCompleto, RelatorioDiario, ValorDoStock } from '../../types/dominio';
import { ContextoDeSessao, type Sessao } from '../auth/contexto';
import { EcraDeRelatorios } from './EcraDeRelatorios';

const { pedir, descarregar } = vi.hoisted(() => ({ pedir: vi.fn(), descarregar: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
  descarregar,
}));

const DIARIO: RelatorioDiario = {
  de: '2026-10-16',
  ate: '2026-10-16',
  dias: [{ dia: '2026-10-16', vendas: 2, receita: 16500, desconto: 0, lucro: 2150 }],
  totais: { vendas: 2, receita: 16500, desconto: 0, lucro: 2150 },
  porFormaPagamento: [
    { formaPagamento: 'mpesa', nome: 'M-Pesa', vendas: 1, receita: 16000 },
    { formaPagamento: 'dinheiro', nome: 'Dinheiro', vendas: 1, receita: 500 },
  ],
};

const VALOR_DO_STOCK: ValorDoStock = {
  totalDeCusto: 28000,
  totalDeVenda: 40000,
  produtos: {
    conteudo: [
      {
        produtoId: 'cigarros',
        nome: 'Cigarros SM',
        unidadeBase: 'unidade',
        stock: 800,
        custoUnitario: 35,
        vendaUnitaria: 50,
        valorDeCusto: 28000,
        valorDeVenda: 40000,
      },
    ],
    pagina: 0,
    tamanho: 100,
    total: 1,
    totalPaginas: 1,
  },
};

const SEM_VENDAS: RelatorioDiario = {
  ...DIARIO,
  dias: [],
  totais: { vendas: 0, receita: 0, desconto: 0, lucro: 0 },
  porFormaPagamento: [],
};

/*
 * Os numeros fecham de proposito: a soma dos produtos tem de dar o bruto, e
 * o bruto menos o desconto tem de dar o liquido. Um exemplo que nao fecha
 * esconde exactamente os erros que estas tabelas existem para mostrar.
 */
const COMPLETO: RelatorioCompleto = {
  periodo: { de: '2026-10-16', ate: '2026-10-16', dias: 1 },
  totais: {
    vendas: 2,
    unidades: 224,
    linhas: 3,
    bruto: 16800,
    desconto: 300,
    liquido: 16500,
    custo: 14350,
    lucro: 2150,
    ticketMedio: 8250,
  },
  anterior: { de: '2026-10-15', ate: '2026-10-15', vendas: 1, liquido: 15000, lucro: 1800 },
  canceladas: { vendas: 1, valor: 800 },
  produtos: [
    {
      produtoId: 'cigarros',
      nome: 'Cigarros SM',
      unidadeBase: 'unidade',
      categoriaNome: 'Tabaco',
      quantidade: 200,
      vendas: 1,
      receita: 16000,
      custo: 14000,
      lucro: 2000,
      niveis: [
        { nome: 'Maco', quantidade: 9 },
        { nome: 'Unidade', quantidade: 20 },
      ],
    },
    {
      produtoId: 'agua',
      nome: 'Agua Namaacha',
      unidadeBase: 'garrafa',
      categoriaNome: 'Aguas',
      quantidade: 24,
      vendas: 1,
      receita: 800,
      custo: 350,
      lucro: 450,
      niveis: [{ nome: 'Garrafa', quantidade: 24 }],
    },
  ],
  porCategoria: [
    { nome: 'Tabaco', produtos: 1, quantidade: 200, receita: 16000, lucro: 2000 },
    { nome: 'Aguas', produtos: 1, quantidade: 24, receita: 800, lucro: 450 },
  ],
  porHora: [
    { hora: 9, vendas: 1, liquido: 16000 },
    { hora: 19, vendas: 1, liquido: 500 },
  ],
  porPessoa: [
    { utilizadorId: 'u1', nome: 'Dona da loja', vendas: 2, liquido: 16500, desconto: 300 },
  ],
};

const SEM_NADA: RelatorioCompleto = {
  ...COMPLETO,
  totais: {
    ...COMPLETO.totais,
    vendas: 0,
    unidades: 0,
    linhas: 0,
    bruto: 0,
    desconto: 0,
    liquido: 0,
    custo: 0,
    lucro: 0,
    ticketMedio: 0,
  },
  canceladas: { vendas: 0, valor: 0 },
  produtos: [],
  porCategoria: [],
  porHora: [],
  porPessoa: [],
};

const SESSAO: Sessao = {
  aCarregar: false,
  autenticado: true,
  perfil: {
    id: 'u1',
    nome: 'Dona da loja',
    papel: 'dono',
    dono: true,
    ativo: true,
    criadoEm: '2026-01-01T08:00:00Z',
    loja: { id: 'l1', nome: 'Big Brother' },
  },
  erroDeAcesso: null,
  entrar: vi.fn(),
  sair: vi.fn(),
};

function mostrar(vazio = false) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/reports/daily') {
      return Promise.resolve(vazio ? SEM_VENDAS : DIARIO);
    }
    if (caminho === '/reports/full') {
      return Promise.resolve(vazio ? SEM_NADA : COMPLETO);
    }
    if (caminho === '/reports/stock-value') {
      return Promise.resolve(VALOR_DO_STOCK);
    }
    throw new Error(`Caminho não simulado: ${caminho}`);
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ContextoDeSessao.Provider value={SESSAO}>
        <EcraDeRelatorios />
      </ContextoDeSessao.Provider>
    </QueryClientProvider>,
  );
}

/** O cartão de indicador com este título. */
function indicador(titulo: string): HTMLElement {
  return screen.getByText(titulo, { selector: '.resumo__titulo' }).closest('div') as HTMLElement;
}

/** A tabela com esta legenda. */
function tabela(legenda: string | RegExp): HTMLElement {
  return screen.getByText(legenda).closest('table') as HTMLElement;
}

/** Os relatórios mostram um assunto de cada vez; escolhe-se em cima. */
async function verAssunto(
  utilizador: ReturnType<typeof userEvent.setup>,
  nome: 'Movimento' | 'Produtos' | 'Categorias' | 'Horas' | 'Equipa' | 'Stock',
) {
  await utilizador.click(screen.getByRole('button', { name: nome }));
}

describe('Ecrã de relatórios', () => {
  beforeEach(() => {
    pedir.mockReset();
    descarregar.mockReset();
    descarregar.mockResolvedValue(undefined);
  });

  it('mostra receita, lucro e margem do período', async () => {
    mostrar();
    // Os títulos dos painéis aparecem logo; esperar por um valor calculado.
    await screen.findByText('13%');

    expect(within(indicador('Receita')).getByText('16 500,00 MT')).toBeInTheDocument();
    expect(within(indicador('Lucro')).getByText('2 150,00 MT')).toBeInTheDocument();
    // 2 150 de 16 500 dá 13%.
    expect(within(indicador('Margem')).getByText('13%')).toBeInTheDocument();
    expect(within(indicador('Vendas')).getByText('2')).toBeInTheDocument();
  });

  it('desenha o gráfico e deixa os mesmos números numa tabela', async () => {
    mostrar();

    expect(await screen.findByRole('img', { name: /Receita e lucro por dia/ })).toBeInTheDocument();

    // A tabela é a alternativa para quem não distingue as cores.
    const linha = within(tabela('Receita e lucro, dia a dia')).getAllByRole('row')[1];
    expect(linha).toHaveTextContent('16 500,00 MT');
    expect(linha).toHaveTextContent('2 150,00 MT');
  });

  it('mostra o peso de cada forma de pagamento', async () => {
    mostrar();
    await screen.findByRole('img', { name: 'M-Pesa: 97% do total' });

    // 16 000 de 16 500 dá 97%.
    const mpesa = screen
      .getByRole('img', { name: 'M-Pesa: 97% do total' })
      .closest('.proporcao') as HTMLElement;

    expect(within(mpesa).getByText('16 000,00 MT')).toBeInTheDocument();
    expect(within(mpesa).getByText(/1 venda/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Dinheiro: 3% do total' })).toBeInTheDocument();
  });

  it('mostra a quantidade e o valor de cada produto', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Produtos');
    await screen.findByText(/Quantidade e valor de cada produto/);

    const linha = within(tabela(/Quantidade e valor de cada produto/)).getAllByRole('row')[1];

    expect(linha).toHaveTextContent('Cigarros SM');
    expect(linha).toHaveTextContent('200 unidades');
    expect(linha).toHaveTextContent('16 000,00 MT');
    expect(linha).toHaveTextContent('2 000,00 MT');
  });

  it('e diz por que niveis saiu, que e o que se reconhece da prateleira', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Produtos');
    await screen.findByText(/Quantidade e valor de cada produto/);

    const linha = within(tabela(/Quantidade e valor de cada produto/)).getAllByRole('row')[1];

    // "200 unidades" e a conta; "9 macos e 20 unidades" e o que saiu.
    expect(linha).toHaveTextContent('9 macos · 20 unidades');
  });

  /*
   * O limite de dez produtos era o problema que trouxe este relatorio: nao
   * havia como saber o total, porque a lista nao estava toda la. A linha de
   * totais so e verdade se todos os produtos aparecerem.
   */
  it('e fecha com uma linha de totais que bate com os produtos', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Produtos');
    await screen.findByText(/Quantidade e valor de cada produto/);

    const rodape = within(tabela(/Quantidade e valor de cada produto/))
      .getAllByRole('row')
      .at(-1);

    // 16 000 dos cigarros + 800 da agua.
    expect(rodape).toHaveTextContent('Total');
    expect(rodape).toHaveTextContent('16 800,00 MT');
    expect(rodape).toHaveTextContent('224 un. base');
  });

  it('separa a receita por categoria', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Categorias');

    expect(await screen.findByText('Tabaco')).toBeInTheDocument();
    expect(screen.getByText('Aguas')).toBeInTheDocument();
  });

  it('mostra a que horas a loja vende, na hora da loja', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Horas');

    const linha = within(tabela(/Vendas e valor por hora/)).getAllByRole('row')[1];
    expect(linha).toHaveTextContent('09:00');
  });

  it('e quanto cada pessoa vendeu, com o desconto que deu', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Equipa');

    const linha = within(tabela(/Vendas por pessoa/)).getAllByRole('row')[1];
    expect(linha).toHaveTextContent('Dona da loja');
    expect(linha).toHaveTextContent('16 500,00 MT');
    expect(linha).toHaveTextContent('300,00 MT');
  });

  it('compara com o periodo anterior, e diz que base esta a comparar', async () => {
    mostrar();

    // 16 500 contra 15 000 sao mais 10%. O cartao desenha-se antes de a
    // resposta chegar, com um travessao, por isso espera-se pelo numero.
    expect(await screen.findByText('+10%')).toBeInTheDocument();
    expect(indicador('Face ao anterior')).toHaveTextContent('contra 15 000,00 MT');
  });

  it('mostra o valor do stock ao custo e a preço de venda', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Stock');

    await screen.findAllByText('28 000,00 MT');
    const cabecalho = screen
      .getByText('Valor do stock', { selector: '.painel__titulo' })
      .closest('.painel__cabecalho') as HTMLElement;

    expect(within(cabecalho).getByText('28 000,00 MT')).toBeInTheDocument();
    expect(within(cabecalho).getByText('40 000,00 MT')).toBeInTheDocument();
  });

  it('avisa quando não há vendas no período', async () => {
    mostrar(true);

    // O movimento é o assunto com que o ecrã abre.
    expect(await screen.findByText('Sem vendas neste período')).toBeInTheDocument();
    expect(screen.getByText('Sem pagamentos no período')).toBeInTheDocument();
  });

  it('exporta o CSV do período escolhido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Receita e lucro por dia');

    await utilizador.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    expect(descarregar).toHaveBeenCalledTimes(1);
    const [caminho, nome, parametros] = descarregar.mock.calls[0] as [
      string,
      string,
      { de: string; ate: string },
    ];
    expect(caminho).toBe('/reports/export.csv');
    expect(nome).toMatch(/^vendas-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(parametros.de).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('mostra o erro quando a exportação falha', async () => {
    const utilizador = userEvent.setup();
    descarregar.mockRejectedValue(new Error('Sem ligação ao servidor.'));
    mostrar();
    await screen.findByText('Receita e lucro por dia');

    await utilizador.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem ligação ao servidor.');
  });

  it('o período escolhido muda o intervalo pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Receita e lucro por dia');

    await utilizador.click(screen.getByRole('button', { name: '7 dias' }));

    const de = screen.getByLabelText('De') as HTMLInputElement;
    const ate = screen.getByLabelText('Até') as HTMLInputElement;
    expect(de.value < ate.value).toBe(true);
  });

  it('mostra um assunto de cada vez', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Receita e lucro por dia');

    // O movimento é o que abre; o resto está fora do caminho.
    expect(
      screen.queryByText(/Quanto se vendeu de cada produto/, { selector: '.painel__titulo' }),
    ).toBeNull();
    expect(screen.queryByText('Valor do stock', { selector: '.painel__titulo' })).toBeNull();

    await verAssunto(utilizador, 'Produtos');
    expect(
      await screen.findByText(/Quanto se vendeu de cada produto/, { selector: '.painel__titulo' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Receita e lucro por dia')).not.toBeInTheDocument();
  });
});
