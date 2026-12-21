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
    aEsperaDaCaixa: 0,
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

  /** Põe uma venda na fila e deixa o servidor recusá-la. */
  async function umaRecusada() {
    await juntarAFila('venda', venda('venda-1'));
    pedir.mockRejectedValue(
      new ErroDaApiError(409, 'STOCK_INSUFICIENTE', 'Stock insuficiente para Cigarros SM.'),
    );
    await sincronizar();
    mostrar({ porEnviar: 0, recusadas: 1 });
    return (await screen.findByText('Venda com 2 produtos')).closest('li') as HTMLElement;
  }

  it('mostra a razão de uma operação recusada e deixa descartá-la', async () => {
    const utilizador = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const cartao = await umaRecusada();

    expect(within(cartao).getByRole('alert')).toHaveTextContent('Stock insuficiente');

    await utilizador.click(within(cartao).getByRole('button', { name: 'Descartar' }));

    await waitFor(async () => expect(await operacoesNaFila()).toHaveLength(0));
  });

  /*
   * O que se perde ao descartar é mercadoria que já saiu da loja. Um toque
   * sem pergunta apaga uma venda e não há como a recuperar.
   */
  it('e descartar pergunta primeiro — dizer que não deixa tudo como estava', async () => {
    const utilizador = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const cartao = await umaRecusada();

    await utilizador.click(within(cartao).getByRole('button', { name: 'Descartar' }));

    expect(await operacoesNaFila()).toHaveLength(1);
  });

  /*
   * Deitar fora era a única saída, e a mercadoria já tinha saído da loja.
   * Depois de o dono dar entrada do stock que faltava, isto volta a tentar.
   */
  it('uma recusada pode voltar à fila, em vez de só se poder deitar fora', async () => {
    const utilizador = userEvent.setup();
    const cartao = await umaRecusada();

    await utilizador.click(within(cartao).getByRole('button', { name: 'Tentar outra vez' }));

    await waitFor(async () => {
      const fila = await operacoesNaFila();
      expect(fila).toHaveLength(1);
      expect(fila[0]?.recusada).toBe(false);
    });
  });

  /*
   * A caixa fechada é um 403, como a falta de permissão — mas a venda é boa
   * e entra assim que o dono abrir a caixa. Dizê-la como recusa mandava o
   * caixa deitar fora uma venda que só precisava de esperar.
   */
  it('a caixa fechada não é recusa: fica à espera, e o ecrã di-lo', async () => {
    await juntarAFila('venda', venda('venda-2'));
    pedir.mockRejectedValue(
      new ErroDaApiError(403, 'CAIXA_FECHADA', 'A caixa está fechada. Peça ao dono para a abrir.'),
    );
    const resultado = await sincronizar();

    expect(resultado.recusadas).toBe(0);
    expect(resultado.aEsperaDaCaixa).toBe(1);

    mostrar({ porEnviar: 1, aEsperaDaCaixa: 1 });

    const cartao = (await screen.findByText('Venda com 2 produtos')).closest('li') as HTMLElement;
    expect(cartao).toHaveTextContent('A caixa está fechada');
    // E não lhe aparece o botão de deitar fora.
    expect(within(cartao).queryByRole('button', { name: 'Descartar' })).toBeNull();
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
