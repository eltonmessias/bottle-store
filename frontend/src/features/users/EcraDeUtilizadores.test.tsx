import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pagina, Perfil } from '../../types/dominio';
import { EcraDeUtilizadores } from './EcraDeUtilizadores';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));
vi.mock('../auth/useSessao', () => ({
  useSessao: () => ({ perfil: { id: 'dona', nome: 'Dona Maria', papel: 'dono', dono: true } }),
  usePode: () => true,
}));

const PERFIS: Perfil[] = [
  {
    id: 'dona',
    nome: 'Dona Maria',
    papel: 'dono',
    dono: true,
    ativo: true,
    criadoEm: '2026-10-01T08:00:00Z',
  },
  {
    id: 'joao',
    nome: 'João',
    papel: 'gerente',
    dono: false,
    ativo: true,
    criadoEm: '2026-10-02T08:00:00Z',
  },
];

function pagina(perfis: Perfil[]): Pagina<Perfil> {
  return { conteudo: perfis, pagina: 0, tamanho: 100, total: perfis.length, totalPaginas: 1 };
}

function mostrar(perfis: Perfil[] = PERFIS) {
  pedir.mockImplementation((caminho: string, opcoes?: { metodo?: string }) => {
    if (caminho === '/profiles' && !opcoes?.metodo) {
      return Promise.resolve(pagina(perfis));
    }
    if (caminho.includes('/reactivate') || opcoes?.metodo === 'DELETE') {
      return Promise.resolve(PERFIS[1]);
    }
    if (caminho === '/profiles' && opcoes?.metodo === 'POST') {
      return Promise.resolve(PERFIS[1]);
    }
    if (caminho.includes('/papel')) {
      return Promise.resolve(PERFIS[1]);
    }
    throw new Error(`Caminho não simulado: ${caminho}`);
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeUtilizadores />
    </QueryClientProvider>,
  );
}

describe('Ecrã de utilizadores', () => {
  beforeEach(() => {
    pedir.mockReset();
  });

  it('lista quem tem acesso, com o papel', async () => {
    mostrar();

    const linha = (await screen.findByRole('rowheader', { name: /Dona Maria/ })).closest(
      'tr',
    ) as HTMLElement;
    // O papel diz-se por extenso na célula, e repete-se na lista que o muda.
    expect(linha.querySelector('[data-etiqueta="Papel"]')).toHaveTextContent('Dono');
    expect(within(linha).getByLabelText('Papel de Dona Maria')).toHaveValue('dono');
    expect(within(linha).getByText(/é você/)).toBeInTheDocument();

    const outra = screen.getByText('João').closest('tr') as HTMLElement;
    expect(within(outra).getByLabelText('Papel de João')).toHaveValue('gerente');
  });

  it('dá entrada a alguém com email, password e papel', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('João');

    await utilizador.click(screen.getByRole('button', { name: 'Dar acesso' }));
    const janela = await screen.findByRole('dialog');
    await utilizador.type(within(janela).getByLabelText('Email'), 'ana@loja.co.mz');
    await utilizador.type(within(janela).getByLabelText(/Password inicial/), 'umaPasswordLonga');
    await utilizador.type(within(janela).getByLabelText('Nome a mostrar'), 'Ana');
    await utilizador.click(within(janela).getByRole('button', { name: 'Dar acesso' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/profiles', {
        metodo: 'POST',
        corpo: {
          email: 'ana@loja.co.mz',
          password: 'umaPasswordLonga',
          nome: 'Ana',
          papel: 'caixa',
        },
      }),
    );
  });

  it('não deixa gravar uma password curta', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('João');

    await utilizador.click(screen.getByRole('button', { name: 'Dar acesso' }));
    const janela = await screen.findByRole('dialog');
    await utilizador.type(within(janela).getByLabelText('Email'), 'ana@loja.co.mz');
    await utilizador.type(within(janela).getByLabelText(/Password inicial/), 'curta');
    await utilizador.type(within(janela).getByLabelText('Nome a mostrar'), 'Ana');

    // O backend recusa-a de qualquer forma; o ecrã não a deixa chegar lá.
    expect(within(janela).getByRole('button', { name: 'Dar acesso' })).toBeDisabled();
  });

  it('não deixa gravar um email que não é email', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('João');

    await utilizador.click(screen.getByRole('button', { name: 'Dar acesso' }));
    const janela = await screen.findByRole('dialog');
    await utilizador.type(within(janela).getByLabelText('Email'), 'ana-sem-arroba');
    await utilizador.type(within(janela).getByLabelText(/Password inicial/), 'umaPasswordLonga');
    await utilizador.type(within(janela).getByLabelText('Nome a mostrar'), 'Ana');

    expect(within(janela).getByText(/não parece válido/)).toBeInTheDocument();
    expect(within(janela).getByRole('button', { name: 'Dar acesso' })).toBeDisabled();
  });

  it('muda o papel escolhendo qual, e não alternando entre dois', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('João')).closest('tr') as HTMLElement;

    const escolha = within(linha).getByLabelText('Papel de João');
    expect([...(escolha as HTMLSelectElement).options].map((o) => o.value)).toEqual([
      'dono',
      'gerente',
      'caixa',
    ]);

    await utilizador.selectOptions(escolha, 'caixa');

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/profiles/joao/papel', {
        metodo: 'PUT',
        parametros: { papel: 'caixa' },
      }),
    );
  });

  it('mostra a recusa do backend ao tirar o último dono', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByRole('rowheader', { name: /Dona Maria/ })).closest(
      'tr',
    ) as HTMLElement;

    const { ErroDaApiError } = await import('../../lib/api');
    pedir.mockRejectedValueOnce(
      new ErroDaApiError(409, 'ULTIMO_DONO', 'Esta é a única conta de dono.'),
    );
    await utilizador.selectOptions(within(linha).getByLabelText('Papel de Dona Maria'), 'caixa');

    expect(await screen.findByText(/Esta é a única conta de dono/)).toBeInTheDocument();
  });

  it('retira o acesso sem apagar quem registou as vendas', async () => {
    const utilizador = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    mostrar();
    const linha = (await screen.findByText('João')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Retirar acesso' }));

    await waitFor(() => expect(pedir).toHaveBeenCalledWith('/profiles/joao', { metodo: 'DELETE' }));
  });

  it('quem está sem acesso mostra-o, e pode tê-lo de volta', async () => {
    const utilizador = userEvent.setup();
    mostrar([{ ...PERFIS[1]!, ativo: false }]);
    const linha = (await screen.findByText('João')).closest('tr') as HTMLElement;

    expect(within(linha).getByText('sem acesso')).toBeInTheDocument();
    // Enquanto não entrar, não se lhe muda o papel.
    expect(within(linha).getByLabelText('Papel de João')).toBeDisabled();

    await utilizador.click(within(linha).getByRole('button', { name: 'Devolver acesso' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/profiles/joao/reactivate', { metodo: 'POST' }),
    );
  });
});
