import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDaApiError, ErroDeRede } from '../lib/api';
import type { MovimentoParaGravar, VendaParaGravar } from '../types/dominio';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  pedir,
}));

const { fecharBaseLocal } = await import('./baseLocal');
const { descartar, juntarAFila, limparFila, operacoesNaFila, quantasPorEnviar, sincronizar } =
  await import('./outbox');

function venda(id: string): VendaParaGravar {
  return {
    id,
    itens: [{ produtoId: 'cigarros', nivelId: 'caixa', quantidade: 1 }],
    desconto: 0,
    formaPagamento: 'dinheiro',
    valorRecebido: 10000,
  };
}

function movimento(id: string): MovimentoParaGravar {
  return { id, produtoId: 'cigarros', tipo: 'entrada', quantidade: 200, nivelId: null };
}

describe('fila de sincronização', () => {
  beforeEach(async () => {
    pedir.mockReset();
    await limparFila();
  });

  afterEach(async () => {
    await fecharBaseLocal();
  });

  it('guarda a operação com o id que já tem', async () => {
    await juntarAFila('venda', venda('venda-1'));

    const fila = await operacoesNaFila();
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ id: 'venda-1', tipo: 'venda', tentativas: 0 });
    expect(await quantasPorEnviar()).toBe(1);
  });

  it('a mesma operação duas vezes não duplica a fila', async () => {
    await juntarAFila('venda', venda('venda-1'));
    await juntarAFila('venda', venda('venda-1'));

    expect(await operacoesNaFila()).toHaveLength(1);
  });

  it('envia pela ordem em que as operações foram criadas', async () => {
    pedir.mockResolvedValue({});
    await juntarAFila('venda', venda('primeira'));
    await new Promise((resolver) => setTimeout(resolver, 2));
    await juntarAFila('movimento', movimento('segunda'));

    await sincronizar();

    const idsEnviados = pedir.mock.calls.map(
      ([, opcoes]) => (opcoes as { corpo: { id: string } }).corpo.id,
    );
    expect(idsEnviados).toEqual(['primeira', 'segunda']);
  });

  it('manda cada operação para o seu endereço', async () => {
    pedir.mockResolvedValue({});
    await juntarAFila('venda', venda('v1'));
    await juntarAFila('movimento', movimento('m1'));

    await sincronizar();

    const caminhos = pedir.mock.calls.map(([caminho]) => caminho);
    expect(caminhos).toContain('/sales');
    expect(caminhos).toContain('/stock/movements');
  });

  it('o que é enviado sai da fila', async () => {
    pedir.mockResolvedValue({});
    await juntarAFila('venda', venda('venda-1'));

    const resultado = await sincronizar();

    expect(resultado.enviadas).toBe(1);
    expect(await operacoesNaFila()).toHaveLength(0);
  });

  it('sem ligação, nada se perde e nada é enviado', async () => {
    pedir.mockRejectedValue(new ErroDeRede());
    await juntarAFila('venda', venda('venda-1'));

    const resultado = await sincronizar();

    expect(resultado.enviadas).toBe(0);
    expect(resultado.porEnviar).toBe(1);
    expect(await operacoesNaFila()).toHaveLength(1);
  });

  it('sem ligação, para à primeira falha em vez de tentar tudo', async () => {
    pedir.mockRejectedValue(new ErroDeRede());
    await juntarAFila('venda', venda('v1'));
    await juntarAFila('venda', venda('v2'));
    await juntarAFila('venda', venda('v3'));

    await sincronizar();

    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('uma venda recusada pelo servidor fica marcada e não se repete', async () => {
    pedir.mockRejectedValue(
      new ErroDaApiError(409, 'STOCK_INSUFICIENTE', 'Stock insuficiente para Cigarros SM.'),
    );
    await juntarAFila('venda', venda('venda-1'));

    await sincronizar();

    const [operacao] = await operacoesNaFila();
    expect(operacao?.recusada).toBe(true);
    expect(operacao?.erro).toContain('Stock insuficiente');
    expect(await quantasPorEnviar()).toBe(0);

    // Uma segunda tentativa não volta a incomodar o servidor.
    pedir.mockClear();
    await sincronizar();
    expect(pedir).not.toHaveBeenCalled();
  });

  it('uma falha de sessão não é recusa: tenta outra vez quando houver sessão', async () => {
    pedir.mockRejectedValue(new ErroDaApiError(401, 'NAO_AUTENTICADO', 'Inicie sessão.'));
    await juntarAFila('venda', venda('venda-1'));

    await sincronizar();

    const [operacao] = await operacoesNaFila();
    expect(operacao?.recusada).toBeFalsy();
    expect(operacao?.tentativas).toBe(1);
    expect(await quantasPorEnviar()).toBe(1);
  });

  it('uma recusa pode ser descartada pelo utilizador', async () => {
    pedir.mockRejectedValue(new ErroDaApiError(409, 'CONFLITO', 'Não dá.'));
    await juntarAFila('venda', venda('venda-1'));
    await sincronizar();

    await descartar('venda-1');

    expect(await operacoesNaFila()).toHaveLength(0);
  });

  it('a recusa de uma venda não trava as seguintes', async () => {
    pedir
      .mockRejectedValueOnce(new ErroDaApiError(409, 'STOCK_INSUFICIENTE', 'Sem stock.'))
      .mockResolvedValueOnce({});
    await juntarAFila('venda', venda('v1'));
    await new Promise((resolver) => setTimeout(resolver, 2));
    await juntarAFila('venda', venda('v2'));

    const resultado = await sincronizar();

    expect(resultado.enviadas).toBe(1);
    const fila = await operacoesNaFila();
    expect(fila).toHaveLength(1);
    expect(fila[0]?.id).toBe('v1');
  });

  it('quando a ligação volta, a fila toda é enviada', async () => {
    // Primeiro sem ligação.
    pedir.mockRejectedValue(new ErroDeRede());
    await juntarAFila('venda', venda('v1'));
    await new Promise((resolver) => setTimeout(resolver, 2));
    await juntarAFila('venda', venda('v2'));
    await sincronizar();
    expect(await quantasPorEnviar()).toBe(2);

    // Depois com ligação.
    pedir.mockReset();
    pedir.mockResolvedValue({});
    const resultado = await sincronizar();

    expect(resultado.enviadas).toBe(2);
    expect(await quantasPorEnviar()).toBe(0);
  });
});
