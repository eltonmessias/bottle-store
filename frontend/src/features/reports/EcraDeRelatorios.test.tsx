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

function mostrar(vazio = false) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/reports/daily') {
      return Promise.resolve(
        vazio
          ? {
              ...DIARIO,
              dias: [],
              totais: { vendas: 0, receita: 0, desconto: 0, lucro: 0 },
              porFormaPagamento: [],
            }
          : DIARIO,
      );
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

/** A tabela com esta legenda. */
function tabela(legenda: string | RegExp) {
  return screen.getByText(legenda).closest('table') as HTMLElement;
}

describe('Ecrã de relatórios', () => {
  beforeEach(() => {
    pedir.mockReset();
    descarregar.mockReset();
    descarregar.mockResolvedValue(undefined);
  });

  it('mostra receita e lucro do intervalo', async () => {
    mostrar();

    const receita = await screen.findByText('Receita', { selector: '.resumo__titulo' });
    expect(
      within(receita.closest('div') as HTMLElement).getByText('16 500,00 MT'),
    ).toBeInTheDocument();

    const lucro = screen.getByText('Lucro', { selector: '.resumo__titulo' });
    expect(
      within(lucro.closest('div') as HTMLElement).getByText('2 150,00 MT'),
    ).toBeInTheDocument();
  });

  it('mostra a receita por forma de pagamento', async () => {
    mostrar();

    const porForma = await screen.findByText('Receita por forma de pagamento');
    const linhas = within(porForma.closest('table') as HTMLElement).getAllByRole('row');

    expect(linhas[1]).toHaveTextContent('M-Pesa');
    expect(linhas[1]).toHaveTextContent('16 000,00 MT');
    expect(linhas[2]).toHaveTextContent('Dinheiro');
  });

  it('mostra os produtos mais vendidos em unidades base', async () => {
    mostrar();

    await screen.findByText(/Por quantidade vendida/);
    const linha = within(tabela(/Por quantidade vendida/)).getAllByRole('row')[1];

    expect(linha).toHaveTextContent('Cigarros SM');
    expect(linha).toHaveTextContent('200 unidade');
    expect(linha).toHaveTextContent('2 000,00 MT');
  });

  it('mostra o valor do stock ao custo e a preço de venda', async () => {
    mostrar();

    const aoCusto = await screen.findByText('Ao custo', { selector: '.resumo__titulo' });
    expect(
      within(aoCusto.closest('div') as HTMLElement).getByText('28 000,00 MT'),
    ).toBeInTheDocument();

    const aPrecoDeVenda = screen.getByText('A preço de venda', { selector: '.resumo__titulo' });
    expect(
      within(aPrecoDeVenda.closest('div') as HTMLElement).getByText('40 000,00 MT'),
    ).toBeInTheDocument();
  });

  it('avisa quando não há vendas no intervalo', async () => {
    mostrar(true);

    expect(await screen.findAllByText('Não há vendas neste intervalo.')).toHaveLength(2);
  });

  it('exporta o CSV do intervalo escolhido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText(/Por quantidade vendida/);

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
    await screen.findByText(/Por quantidade vendida/);

    await utilizador.click(screen.getByRole('button', { name: 'Exportar CSV' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem ligação ao servidor.');
  });

  it('os atalhos mudam o intervalo', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText(/Por quantidade vendida/);

    await utilizador.click(screen.getByRole('button', { name: 'Últimos 7 dias' }));

    const de = screen.getByLabelText('De') as HTMLInputElement;
    const ate = screen.getByLabelText('Até') as HTMLInputElement;
    expect(de.value < ate.value).toBe(true);
  });
});
