import 'fake-indexeddb/auto';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDaApiError, ErroDeRede } from '../lib/api';
import type { VendaParaGravar } from '../types/dominio';
import { ContextoDeSincronizacao, type EstadoDaSincronizacao } from './contexto';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  pedir,
}));

const { fecharBaseLocal } = await import('./baseLocal');
const { juntarAFila, limparFila, operacoesNaFila, sincronizar } = await import('./outbox');
const { FilaDeOperacoes } = await import('./FilaDeOperacoes');

function venda(id: string): VendaParaGravar {
  return {
    id,
    itens: [
      { produtoId: 'cigarros', nivelId: 'caixa', quantidade: 1 },
      { produtoId: 'cigarros', nivelId: 'unidade', quantidade: 2 },
    ],
    desconto: 0,
    formaPagamento: 'dinheiro',
    valorRecebido: 10000,
  };
}

function mostrar(estado: Partial<EstadoDaSincronizacao> = {}) {
  const sincronizarAgora = estado.sincronizarAgora ?? vi.fn().mockResolvedValue(undefined);
  const valor: EstadoDaSincronizacao = {
    online: true,
    porEnviar: 1,
    recusadas: 0,
    aSincronizar: false,
    sincronizarAgora,
    atualizarContagem: vi.fn().mockResolvedValue(undefined),
    ...estado,
  };

  render(
    <ContextoDeSincronizacao.Provider value={valor}>
      <FilaDeOperacoes />
    </ContextoDeSincronizacao.Provider>,
  );
  return { sincronizarAgora };
}

describe('Fila de operações', () => {
  beforeEach(async () => {
    pedir.mockReset();
    await limparFila();
  });

  afterEach(async () => {
    await fecharBaseLocal();
  });

  it('diz que está tudo enviado quando a fila está vazia', async () => {
    mostrar({ porEnviar: 0 });

    expect(await screen.findByText(/Está tudo enviado/)).toBeInTheDocument();
  });

  it('mostra o que está à espera de ligação', async () => {
    await juntarAFila('venda', venda('venda-1'));

    mostrar();

    expect(await screen.findByText('Venda com 2 produtos')).toBeInTheDocument();
    expect(screen.getByText('À espera de ligação.')).toBeInTheDocument();
  });

  it('o botão de enviar chama a sincronização', async () => {
    const utilizador = userEvent.setup();
    await juntarAFila('venda', venda('venda-1'));
    const { sincronizarAgora } = mostrar();
    await screen.findByText('Venda com 2 produtos');

    await utilizador.click(screen.getByRole('button', { name: /Enviar agora/ }));

    expect(sincronizarAgora).toHaveBeenCalled();
  });

  it('mostra a razão de uma operação recusada e deixa descartá-la', async () => {
    const utilizador = userEvent.setup();
    await juntarAFila('venda', venda('venda-1'));
    pedir.mockRejectedValue(
      new ErroDaApiError(409, 'STOCK_INSUFICIENTE', 'Stock insuficiente para Cigarros SM.'),
    );
    await sincronizar();

    mostrar({ porEnviar: 0, recusadas: 1 });

    const cartao = (await screen.findByText('Venda com 2 produtos')).closest('li') as HTMLElement;
    expect(within(cartao).getByRole('alert')).toHaveTextContent('Stock insuficiente');

    await utilizador.click(within(cartao).getByRole('button', { name: 'Descartar' }));

    await waitFor(async () => expect(await operacoesNaFila()).toHaveLength(0));
  });

  it('uma operação sem ligação não é marcada como recusada', async () => {
    await juntarAFila('movimento', {
      id: 'mov-1',
      produtoId: 'cigarros',
      tipo: 'entrada',
      quantidade: 200,
      nivelId: null,
    });
    pedir.mockRejectedValue(new ErroDeRede());
    await sincronizar();

    mostrar();

    expect(await screen.findByText('Entrada de stock')).toBeInTheDocument();
    expect(screen.getByText('À espera de ligação.')).toBeInTheDocument();
  });
});
