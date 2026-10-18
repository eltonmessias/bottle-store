import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DividaDoCliente, VendaFiada } from '../../types/dominio';
import { EcraDeFiado } from './EcraDeFiado';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));

const DIVIDA: DividaDoCliente = {
  clienteId: 'alberto',
  nome: 'Sr. Alberto',
  telefone: '84 123 4567',
  emDivida: 500,
  vendas: 1,
  maisAntiga: '2026-10-01T08:00:00Z',
};

const VENDA: VendaFiada = {
  vendaId: 'venda-1',
  vendidaEm: '2026-10-01T08:00:00Z',
  total: 500,
  recebido: 200,
  emDivida: 300,
  recebimentos: [
    {
      id: 'rec-1',
      vendaId: 'venda-1',
      valor: 200,
      formaPagamento: 'dinheiro',
      formaPagamentoNome: 'Dinheiro',
      nota: null,
      criadoPor: null,
      criadoEm: '2026-10-05T10:00:00Z',
    },
  ],
};

function mostrar(dividas: DividaDoCliente[] = [DIVIDA], vendas: VendaFiada[] = [VENDA]) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/credit/debts') {
      return Promise.resolve(dividas);
    }
    if (caminho.startsWith('/credit/customers/')) {
      return Promise.resolve(vendas);
    }
    return Promise.resolve({ id: 'rec-2' });
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeFiado />
    </QueryClientProvider>,
  );
}

describe('Ecrã do fiado', () => {
  beforeEach(() => {
    pedir.mockReset();
  });

  it('mostra quem deve, quanto e desde quando', async () => {
    mostrar();

    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;
    expect(linha.querySelector('[data-etiqueta="Em dívida"]')).toHaveTextContent('500,00 MT');
    expect(linha.querySelector('[data-etiqueta="Telefone"]')).toHaveTextContent('84 123 4567');
  });

  it('soma tudo o que está por receber', async () => {
    mostrar([DIVIDA, { ...DIVIDA, clienteId: 'fatima', nome: 'Dona Fátima', emDivida: 250 }]);

    const porReceber = await screen.findByText('Por receber', { selector: '.resumo__titulo' });
    const cartao = porReceber.closest('div') as HTMLElement;

    await waitFor(() => expect(within(cartao).getByText(/750,00/)).toBeInTheDocument());
  });

  it('a ficha do cliente mostra cada venda e o que já pagou', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Ver e receber' }));

    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByText(/total 500,00 MT/)).toBeInTheDocument();
    expect(within(janela).getByText(/Dinheiro · 200,00 MT/)).toBeInTheDocument();
  });

  it('receber abre com o que falta e manda-o para a API', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;
    await utilizador.click(within(linha).getByRole('button', { name: 'Ver e receber' }));
    await utilizador.click(await screen.findByRole('button', { name: 'Receber' }));

    const janela = await screen.findByRole('dialog', { name: 'Receber' });
    // Abre com o que falta: o normal é pagar tudo.
    expect(within(janela).getByLabelText('Valor recebido (MT)')).toHaveValue(300);

    await utilizador.click(within(janela).getByRole('button', { name: /Receber 300,00 MT/ }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/credit/payments', {
        metodo: 'POST',
        corpo: expect.objectContaining({
          vendaId: 'venda-1',
          valor: 300,
          formaPagamento: 'dinheiro',
        }),
      }),
    );
  });

  it('não deixa receber mais do que o que se deve', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;
    await utilizador.click(within(linha).getByRole('button', { name: 'Ver e receber' }));
    await utilizador.click(await screen.findByRole('button', { name: 'Receber' }));

    const janela = await screen.findByRole('dialog', { name: 'Receber' });
    const valor = within(janela).getByLabelText('Valor recebido (MT)');
    await utilizador.clear(valor);
    await utilizador.type(valor, '500');

    expect(within(janela).getByText(/só tem 300,00 MT por receber/)).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: /Receber/ })).toBeDisabled();
  });

  it('sem dívidas, diz que ninguém deve nada', async () => {
    mostrar([]);

    expect(await screen.findByText('Ninguém deve nada')).toBeInTheDocument();
  });
});
