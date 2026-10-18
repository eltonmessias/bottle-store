import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cliente, Pagina } from '../../types/dominio';
import { EcraDeClientes } from './EcraDeClientes';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));

function cliente(parcial: Partial<Cliente> = {}): Cliente {
  return {
    id: 'alberto',
    nome: 'Sr. Alberto',
    telefone: '84 123 4567',
    nota: 'Leva sempre Castle à sexta',
    ativo: true,
    criadoEm: '2026-10-01T08:00:00Z',
    ...parcial,
  };
}

function pagina(clientes: Cliente[]): Pagina<Cliente> {
  return { conteudo: clientes, pagina: 0, tamanho: 100, total: clientes.length, totalPaginas: 1 };
}

function mostrar(clientes: Cliente[] = [cliente()]) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/customers') {
      return Promise.resolve(pagina(clientes));
    }
    return Promise.resolve(cliente());
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeClientes />
    </QueryClientProvider>,
  );
}

describe('Ecrã de clientes', () => {
  beforeEach(() => {
    pedir.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('lista quem compra, com telefone e nota', async () => {
    mostrar();

    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;
    expect(linha.querySelector('[data-etiqueta="Telefone"]')).toHaveTextContent('84 123 4567');
    expect(linha.querySelector('[data-etiqueta="Nota"]')).toHaveTextContent('Castle à sexta');
  });

  it('regista um cliente novo com o nome e o telefone', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Sr. Alberto');

    await utilizador.click(screen.getByRole('button', { name: 'Novo cliente' }));
    const janela = await screen.findByRole('dialog');
    await utilizador.type(within(janela).getByLabelText('Nome'), 'Dona Fátima');
    await utilizador.type(within(janela).getByLabelText('Telefone'), '82 765 4321');
    await utilizador.click(within(janela).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/customers', {
        metodo: 'POST',
        corpo: { nome: 'Dona Fátima', telefone: '82 765 4321', nota: '' },
      }),
    );
  });

  it('sem nome, não deixa guardar', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Sr. Alberto');

    await utilizador.click(screen.getByRole('button', { name: 'Novo cliente' }));
    const janela = await screen.findByRole('dialog');

    expect(within(janela).getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('editar abre com o que já lá está e grava no mesmo cliente', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Editar' }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByLabelText('Nome')).toHaveValue('Sr. Alberto');

    await utilizador.clear(within(janela).getByLabelText('Telefone'));
    await utilizador.type(within(janela).getByLabelText('Telefone'), '82 000 1111');
    await utilizador.click(within(janela).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/customers/alberto', {
        metodo: 'PUT',
        corpo: expect.objectContaining({ telefone: '82 000 1111' }),
      }),
    );
  });

  it('desativar não apaga, e o cliente desativado pode voltar', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Desativar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/customers/alberto', { metodo: 'DELETE' }),
    );
  });

  it('um cliente desativado mostra-o, e oferece reativar', async () => {
    const utilizador = userEvent.setup();
    mostrar([cliente({ ativo: false })]);
    const linha = (await screen.findByText('Sr. Alberto')).closest('tr') as HTMLElement;

    expect(within(linha).getByText('desativado')).toBeInTheDocument();
    await utilizador.click(within(linha).getByRole('button', { name: 'Reativar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/customers/alberto/reactivate', { metodo: 'POST' }),
    );
  });

  it('sem clientes nenhuns, convida a registar o primeiro', async () => {
    mostrar([]);

    expect(await screen.findByText('Ainda não há clientes')).toBeInTheDocument();
  });

  it('a procura vai no pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Sr. Alberto');

    await utilizador.type(screen.getByLabelText('Procurar'), 'fátima');

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/customers', {
        parametros: expect.objectContaining({ q: 'fátima' }),
      }),
    );
  });
});
