import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProdutoMaisVendido, RelatorioDiario, ValorDoStock } from '../../types/dominio';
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

const MAIS_VENDIDOS: ProdutoMaisVendido[] = [
  {
    produtoId: 'cigarros',
    nome: 'Cigarros SM',
    unidadeBase: 'unidade',
    unidadesBase: 200,
    receita: 16000,
    lucro: 2000,
    vendas: 1,
  },
];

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

function mostrar(vazio = false) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/reports/daily') {
      return Promise.resolve(vazio ? SEM_VENDAS : DIARIO);
    }
    if (caminho === '/reports/top-products') {
      return Promise.resolve(vazio ? [] : MAIS_VENDIDOS);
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
      <EcraDeRelatorios />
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
  nome: 'O movimento' | 'Produtos' | 'Valor do stock',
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

  it('mostra os produtos mais vendidos em unidades base', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Produtos');
    await screen.findByText(/Produtos mais vendidos, por quantidade/);

    const linha = within(tabela(/Produtos mais vendidos, por quantidade/)).getAllByRole('row')[1];

    expect(linha).toHaveTextContent('Cigarros SM');
    expect(linha).toHaveTextContent('200 unidade');
    expect(linha).toHaveTextContent('2 000,00 MT');
  });

  it('mostra o valor do stock ao custo e a preço de venda', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await verAssunto(utilizador, 'Valor do stock');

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
      screen.queryByText(/Produtos mais vendidos/, { selector: '.painel__titulo' }),
    ).toBeNull();
    expect(screen.queryByText('Valor do stock', { selector: '.painel__titulo' })).toBeNull();

    await verAssunto(utilizador, 'Produtos');
    expect(
      await screen.findByText(/Produtos mais vendidos/, { selector: '.painel__titulo' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Receita e lucro por dia')).not.toBeInTheDocument();
  });
});
