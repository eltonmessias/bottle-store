import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pagina, Venda } from '../../types/dominio';
import { EcraDeVendas } from './EcraDeVendas';

const { pedir, eDono } = vi.hoisted(() => ({ pedir: vi.fn(), eDono: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));
vi.mock('../auth/useSessao', () => ({
  useEDono: () => eDono(),
  useSessao: () => ({ perfil: { id: 'u1', nome: 'Dona Maria', dono: eDono() } }),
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

function mostrar(vendas: Venda[] = [venda()], dono = true) {
  eDono.mockReturnValue(dono);
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/sales') {
      return Promise.resolve(pagina(vendas));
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
    eDono.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('lista as vendas do intervalo com o total', async () => {
    mostrar();

    expect(await screen.findByRole('button', { name: 'Ver recibo' })).toBeInTheDocument();
    expect(screen.getByText(/1 artigo · M-Pesa/)).toBeInTheDocument();
    // O total aparece na linha e no cartão de resumo do intervalo.
    expect(screen.getAllByText('8 000,00 MT')).toHaveLength(2);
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

  it('o dono pode cancelar a venda a partir do recibo', async () => {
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

  it('o funcionário não vê a opção de cancelar', async () => {
    const utilizador = userEvent.setup();
    mostrar([venda()], false);
    await screen.findByRole('button', { name: 'Ver recibo' });

    await utilizador.click(screen.getByRole('button', { name: 'Ver recibo' }));

    const recibo = await screen.findByRole('dialog');
    expect(
      within(recibo).queryByRole('button', { name: /Cancelar esta venda/ }),
    ).not.toBeInTheDocument();
  });

  it('uma venda cancelada aparece marcada', async () => {
    mostrar([venda({ estado: 'cancelada' })]);

    expect(await screen.findByText(/cancelada/)).toBeInTheDocument();
  });

  it('avisa quando não há vendas', async () => {
    mostrar([]);

    expect(await screen.findByText('Não há vendas neste intervalo.')).toBeInTheDocument();
  });

  it('o filtro de estado vai no pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByRole('button', { name: 'Ver recibo' });

    await utilizador.selectOptions(screen.getByLabelText('Estado'), 'cancelada');

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith(
        '/sales',
        expect.objectContaining({
          parametros: expect.objectContaining({ estado: 'cancelada' }),
        }),
      ),
    );
  });
});
