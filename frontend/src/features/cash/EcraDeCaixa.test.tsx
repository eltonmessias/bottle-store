import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessaoDeCaixa } from '../../types/dominio';
import { EcraDeCaixa } from './EcraDeCaixa';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));

function sessao(parcial: Partial<SessaoDeCaixa> = {}): SessaoDeCaixa {
  return {
    id: 'sessao-1',
    estado: 'aberta',
    abertaPor: 'maria',
    abertaEm: '2026-10-31T05:12:00Z',
    // 16:00 UTC = 18:00 em Maputo, que é a hora de fecho desta loja.
    expiraEm: '2026-10-31T16:00:00Z',
    fechadaPor: null,
    fechadaEm: null,
    nota: null,
    fundo: 500,
    // 500 de fundo mais 1 200 vendidos em dinheiro.
    esperado: 1700,
    contado: null,
    diferenca: null,
    ...parcial,
  };
}

const FECHADA: SessaoDeCaixa = {
  id: null,
  estado: 'fechada',
  abertaPor: null,
  abertaEm: null,
  expiraEm: null,
  fechadaPor: null,
  fechadaEm: null,
  nota: null,
  fundo: 0,
  esperado: 0,
  contado: null,
  diferenca: null,
};

function mostrar(estado: SessaoDeCaixa) {
  pedir.mockImplementation((caminho: string) => {
    if (caminho === '/cash-session') {
      return Promise.resolve(estado);
    }
    return Promise.resolve(sessao());
  });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeCaixa />
    </QueryClientProvider>,
  );
}

describe('Ecrã da caixa', () => {
  beforeEach(() => {
    pedir.mockReset();
  });

  it('com a caixa aberta, diz até que horas e deixa fechar', async () => {
    mostrar(sessao());

    expect(await screen.findByText('Aberta')).toBeInTheDocument();
    // A hora é a de Maputo, não a do UTC que vem na resposta.
    expect(screen.getByText(/fecha às/i)).toHaveTextContent('18:00');
    expect(screen.getByRole('button', { name: 'Fechar a caixa' })).toBeInTheDocument();
  });

  it('com a caixa fechada, só oferece abrir', async () => {
    mostrar(FECHADA);

    expect(await screen.findByRole('button', { name: 'Abrir a caixa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fechar a caixa' })).not.toBeInTheDocument();
    // Quem está ao balcão fica de fora: isso tem de estar escrito no ecrã.
    expect(screen.getByText(/caixa e o gerente ficam de fora/i)).toBeInTheDocument();
  });

  it('expirada, não se abre outra — dá-se mais horas a esta', async () => {
    mostrar(sessao({ estado: 'expirada' }));

    expect(await screen.findByText('Passou a hora')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir a caixa' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mais 2h/ })).toBeInTheDocument();
  });

  it('as horas a acrescentar vão no pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao({ estado: 'expirada' }));

    const campo = await screen.findByLabelText('Dar mais horas');
    await utilizador.clear(campo);
    await utilizador.type(campo, '4');
    await utilizador.click(screen.getByRole('button', { name: /Mais 4h/ }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/cash-session/extend', {
        metodo: 'POST',
        parametros: { horas: 4 },
      }),
    );
  });

  it('fechar pergunta primeiro — põe gente fora do trabalho', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));

    // Enquanto não confirmar, nada foi fechado.
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(pedir).not.toHaveBeenCalledWith('/cash-session/close', expect.anything());

    await utilizador.click(screen.getByRole('button', { name: 'Fechar agora' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/cash-session/close', {
        metodo: 'POST',
        // Fechar sem contar e diferente de contar zero: o servidor guarda a
        // diferenca entre as duas coisas.
        parametros: { nota: undefined, contado: null },
      }),
    );
  });

  it('mostra o que devia estar na gaveta sem ser preciso fechar nada', async () => {
    mostrar(sessao());

    // 500 de fundo mais 1 200 vendidos em dinheiro.
    expect(await screen.findByText('Devia estar na gaveta')).toBeInTheDocument();
    expect(screen.getByText('1 700,00 MT')).toBeInTheDocument();
  });

  it('abrir a caixa leva o fundo de maneio', async () => {
    const utilizador = userEvent.setup();
    mostrar(FECHADA);

    await utilizador.type(await screen.findByLabelText('Fundo de maneio (MT)'), '500');
    await utilizador.click(screen.getByRole('button', { name: 'Abrir a caixa' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/cash-session', {
        metodo: 'POST',
        parametros: { nota: undefined, fundo: 500 },
      }),
    );
  });

  /*
   * A diferenca aparece ANTES de fechar. Depois do fecho ja nao se pode fazer
   * nada com ela a nao ser escreve-la; antes, ainda se pode recontar.
   */
  it('diz a diferenca antes de fechar, e nao depois', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));
    await utilizador.type(screen.getByLabelText('Quanto está na gaveta (MT)'), '1650');

    expect(screen.getByText('Faltam 50,00 MT.')).toBeInTheDocument();
    expect(pedir).not.toHaveBeenCalledWith('/cash-session/close', expect.anything());
  });

  it('e bater certo diz-se por extenso', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));
    await utilizador.type(screen.getByLabelText('Quanto está na gaveta (MT)'), '1700');

    expect(screen.getByText('Bate certo.')).toBeInTheDocument();
  });

  /*
   * E exactamente quando a gaveta nao bate certo que a explicacao vale --
   * daqui a um mes ninguem se lembra do que aconteceu.
   */
  it('havendo diferenca, nao se fecha sem dizer porque', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));
    await utilizador.type(screen.getByLabelText('Quanto está na gaveta (MT)'), '1650');

    expect(screen.getByRole('button', { name: 'Fechar agora' })).toBeDisabled();

    await utilizador.type(screen.getByLabelText(/^Nota/), 'troco mal dado de manhã');

    expect(screen.getByRole('button', { name: 'Fechar agora' })).toBeEnabled();
  });

  it('e o que foi contado vai no pedido', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));
    await utilizador.type(screen.getByLabelText('Quanto está na gaveta (MT)'), '1700');
    await utilizador.click(screen.getByRole('button', { name: 'Fechar agora' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith('/cash-session/close', {
        metodo: 'POST',
        parametros: { nota: undefined, contado: 1700 },
      }),
    );
  });

  it('desistir do fecho deixa a caixa como estava', async () => {
    const utilizador = userEvent.setup();
    mostrar(sessao());

    await utilizador.click(await screen.findByRole('button', { name: 'Fechar a caixa' }));
    await utilizador.click(await screen.findByRole('button', { name: 'Deixar aberta' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(pedir).not.toHaveBeenCalledWith('/cash-session/close', expect.anything());
  });
});
