import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pagina, Produto } from '../../types/dominio';
import { EcraDeProdutos } from './EcraDeProdutos';

const { pedir, podeGerir } = vi.hoisted(() => ({ pedir: vi.fn(), podeGerir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));
vi.mock('../auth/useSessao', () => ({
  usePode: () => podeGerir(),
  useSessao: () => ({ perfil: { id: 'u1', nome: 'Dona Maria', papel: 'dono' } }),
}));

function produto(parcial: Partial<Produto> = {}): Produto {
  return {
    id: 'castle',
    nome: 'Castle Lite',
    categoriaId: null,
    categoriaNome: null,
    unidadeBase: 'embalagem',
    stockInicial: 8,
    stockMinimo: 4,
    ativo: true,
    stockAtual: 8,
    abaixoDoMinimo: false,
    niveis: [
      { id: 'caixa', nome: 'Caixa', fatorBase: 4, precoCompra: 1000, precoVenda: 1400, ordem: 1 },
    ],
    ...parcial,
  };
}

function pagina(produtos: Produto[]): Pagina<Produto> {
  return { conteudo: produtos, pagina: 0, tamanho: 25, total: produtos.length, totalPaginas: 1 };
}

function mostrar(produtos: Produto[] = [produto()], gere = true) {
  podeGerir.mockReturnValue(gere);
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/products') {
      return Promise.resolve(pagina(produtos));
    }
    if (caminho === '/categories') {
      return Promise.resolve(pagina([]));
    }
    if (caminho.includes('/reactivate')) {
      return Promise.resolve(produto({ ativo: true }));
    }
    return Promise.resolve(undefined);
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeProdutos />
    </QueryClientProvider>,
  );
}

describe('Ecrã de produtos', () => {
  beforeEach(() => {
    pedir.mockReset();
    podeGerir.mockReset();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('um produto desativado oferece a volta: reativar', async () => {
    const utilizador = userEvent.setup();
    mostrar([produto({ ativo: false })]);

    const cartao = (await screen.findByText('Castle Lite')).closest('li') as HTMLElement;
    expect(within(cartao).queryByRole('button', { name: 'Desativar' })).not.toBeInTheDocument();

    await utilizador.click(within(cartao).getByRole('button', { name: 'Reativar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/products/castle/reactivate', { metodo: 'POST' }),
    );
  });

  it('um produto ativo oferece desativar, não reativar', async () => {
    mostrar();

    const cartao = (await screen.findByText('Castle Lite')).closest('li') as HTMLElement;
    expect(within(cartao).getByRole('button', { name: 'Desativar' })).toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Reativar' })).not.toBeInTheDocument();
  });

  it('quem não gere o catálogo não vê nem desativar nem reativar', async () => {
    mostrar([produto({ ativo: false })], false);

    const cartao = (await screen.findByText('Castle Lite')).closest('li') as HTMLElement;
    expect(within(cartao).queryByRole('button', { name: 'Reativar' })).not.toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });
});
