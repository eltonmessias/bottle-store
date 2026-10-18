import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pagina, Venda } from '../../types/dominio';
import { EcraDeVendas } from './EcraDeVendas';

const { pedir, podeCancelar } = vi.hoisted(() => ({ pedir: vi.fn(), podeCancelar: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));
vi.mock('../auth/useSessao', () => ({
  usePode: () => podeCancelar(),
  useSessao: () => ({
    perfil: { id: 'u1', nome: 'Dona Maria', papel: podeCancelar() ? 'gerente' : 'caixa' },
  }),
}));

function venda(parcial: Partial<Venda> = {}): Venda {
  return {
    id: 'venda-1',
    subtotal: 8000,
    desconto: 0,
    total: 8000,
    formaPagamento: 'mpesa',
    formaPagamentoNome: 'M-Pesa',
    valorRecebido: null,
    troco: 0,
    estado: 'ativa',
    lucro: 1000,
    criadoPor: null,
    criadoEm: '2026-10-16T10:30:00Z',
    itens: [
      {
        id: 'item-1',
        produtoId: 'cigarros',
        produtoNome: 'Cigarros SM',
        nivelId: 'caixa',
        nivelNome: 'Caixa',
        fatorBase: 200,
        quantidade: 1,
        precoVenda: 8000,
        precoCompra: 7000,
        totalLinha: 8000,
        lucroLinha: 1000,
      },
    ],
    ...parcial,
  };
}

function pagina(vendas: Venda[]): Pagina<Venda> {
  return { conteudo: vendas, pagina: 0, tamanho: 50, total: vendas.length, totalPaginas: 1 };
}

function mostrar(vendas: Venda[] = [venda()], podeAnular = true) {
  podeCancelar.mockReturnValue(podeAnular);
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/sales') {
      return Promise.resolve(pagina(vendas));
    }
    if (caminho === '/sales/summary') {
      // O período inteiro, que não tem de bater certo com a página.
      const ativas = vendas.filter((v) => v.estado === 'ativa');
      const recebido = ativas.reduce((soma, v) => soma + v.total, 0);
      return Promise.resolve({
        vendas: ativas.length,
        recebido,
        vendaMedia: ativas.length > 0 ? recebido / ativas.length : 0,
        canceladas: vendas.length - ativas.length,
      });
    }
    if (caminho.endsWith('/cancel')) {
      return Promise.resolve(venda({ estado: 'cancelada', lucro: 0 }));
    }
    throw new Error(`Caminho não simulado: ${caminho}`);
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeVendas />
    </QueryClientProvider>,
  );
}

describe('Ecrã de vendas', () => {
  beforeEach(() => {
    pedir.mockReset();
    podeCancelar.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('lista as vendas numa tabela, com estado e total', async () => {
    mostrar();

    const linha = (await screen.findByRole('button', { name: 'Ver recibo' })).closest(
      'tr',
    ) as HTMLElement;

    expect(within(linha).getByText('M-Pesa')).toBeInTheDocument();
    expect(within(linha).getByText('ativa')).toBeInTheDocument();
    expect(within(linha).getByText('8 000,00 MT')).toBeInTheDocument();
  });

  it('os indicadores são do período e vêm do backend, não da página', async () => {
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });

    const recebido = screen.getByText('Recebido', { selector: '.resumo__titulo' });
    await waitFor(() =>
      expect(
        within(recebido.closest('div') as HTMLElement).getByText('8 000,00 MT'),
      ).toBeInTheDocument(),
    );
    expect(
      within(recebido.closest('div') as HTMLElement).getByText(/no período/),
    ).toBeInTheDocument();

    const canceladas = screen.getByText('Canceladas', { selector: '.resumo__titulo' });
    expect(within(canceladas.closest('div') as HTMLElement).getByText('0')).toBeInTheDocument();

    expect(pedir).toHaveBeenCalledWith(
      '/sales/summary',
      expect.objectContaining({ parametros: expect.objectContaining({ de: expect.any(String) }) }),
    );
  });

  it('abre o recibo da venda', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });

    await utilizador.click(screen.getByRole('button', { name: 'Ver recibo' }));

    const recibo = await screen.findByRole('dialog');
    expect(within(recibo).getByText('Cigarros SM', { exact: false })).toBeInTheDocument();
    expect(within(recibo).getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
  });

  it('quem pode cancelar anula a venda a partir do recibo', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });
    await utilizador.click(screen.getByRole('button', { name: 'Ver recibo' }));

    await utilizador.click(
      await screen.findByRole('button', { name: /Cancelar esta venda e repor o stock/ }),
    );

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/sales/venda-1/cancel', { metodo: 'POST' }),
    );
    expect(await screen.findByText(/Venda cancelada/)).toBeInTheDocument();
  });

  it('pede confirmação antes de cancelar', async () => {
    const utilizador = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });
    await utilizador.click(screen.getByRole('button', { name: 'Ver recibo' }));

    await utilizador.click(await screen.findByRole('button', { name: /Cancelar esta venda/ }));

    expect(pedir).not.toHaveBeenCalledWith('/sales/venda-1/cancel', expect.anything());
  });

  it('o caixa não vê a opção de cancelar', async () => {
    const utilizador = userEvent.setup();
    mostrar([venda()], false);
    await screen.findByRole('button', { name: 'Ver recibo' });

    await utilizador.click(screen.getByRole('button', { name: 'Ver recibo' }));

    const recibo = await screen.findByRole('dialog');
    expect(
      within(recibo).queryByRole('button', { name: /Cancelar esta venda/ }),
    ).not.toBeInTheDocument();
  });

  it('uma venda cancelada aparece marcada na tabela', async () => {
    mostrar([venda({ estado: 'cancelada' })]);

    const linha = (await screen.findByRole('button', { name: 'Ver recibo' })).closest(
      'tr',
    ) as HTMLElement;
    expect(within(linha).getByText('cancelada')).toBeInTheDocument();
  });

  it('sem vendas nenhumas, diz que ainda não há — e não que o filtro falhou', async () => {
    mostrar([]);

    expect(await screen.findByText('Ainda não há vendas registadas.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ver hoje/ })).not.toBeInTheDocument();
  });

  it('com um filtro posto, diz que é o filtro e oferece limpá-lo', async () => {
    const utilizador = userEvent.setup();
    mostrar([]);
    await screen.findByText('Ainda não há vendas registadas.');

    await utilizador.click(screen.getByRole('button', { name: 'Canceladas' }));

    expect(await screen.findByText('Nada corresponde a este filtro.')).toBeInTheDocument();
    await utilizador.click(screen.getByRole('button', { name: 'Ver hoje, todas' }));
    expect(await screen.findByText('Ainda não há vendas registadas.')).toBeInTheDocument();
  });

  it('o filtro de estado vai no pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });

    await utilizador.click(screen.getByRole('button', { name: 'Canceladas' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith(
        '/sales',
        expect.objectContaining({
          parametros: expect.objectContaining({ estado: 'cancelada' }),
        }),
      ),
    );
  });

  it('a paginação diz quantas vendas há ao todo', async () => {
    pedir.mockImplementation(() =>
      Promise.resolve({ conteudo: [venda()], pagina: 0, tamanho: 25, total: 60, totalPaginas: 3 }),
    );
    podeCancelar.mockReturnValue(true);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <EcraDeVendas />
      </QueryClientProvider>,
    );

    // O texto é montado com vários pedaços: compara-se pelo conteúdo todo.
    expect(await screen.findByText(/de 60$/)).toBeInTheDocument();
    expect(screen.getByText(/^1 de 3$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Seguinte' })).toBeEnabled();
  });

  it('a tabela leva o nome de cada coluna, para virar cartões no telemóvel', async () => {
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });

    const tabela = screen.getByRole('table', { name: 'Vendas do período' });
    expect(tabela).toHaveClass('tabela--adaptavel');

    // Num ecrã estreito é esta etiqueta que diz o que o número significa.
    const etiquetas = [...tabela.querySelectorAll('tbody td[data-etiqueta]')].map((celula) =>
      celula.getAttribute('data-etiqueta'),
    );
    expect(etiquetas).toContain('Pagamento');
    expect(etiquetas).toContain('Total');
    expect(etiquetas).toContain('Estado');
  });
});
