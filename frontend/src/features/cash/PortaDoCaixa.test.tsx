import { onlineManager, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoDeSessao, type Sessao } from '../auth/contexto';
import type { Papel, SessaoDeCaixa } from '../../types/dominio';
import { PortaDoCaixa } from './PortaDoCaixa';

const { pedir, porEnviar } = vi.hoisted(() => ({ pedir: vi.fn(), porEnviar: { valor: 0 } }));

/*
 * A porta pergunta à fila quantas vendas estão à espera. A fila vive no
 * SincronizacaoProvider, que está acima dela na aplicação a sério — aqui
 * finge-se, para o teste poder mexer no número.
 */
vi.mock('../../sync/useSincronizacao', () => ({
  useSincronizacao: () => ({
    online: true,
    porEnviar: porEnviar.valor,
    recusadas: 0,
    aEsperaDaCaixa: 0,
    aSincronizar: false,
    sincronizarAgora: vi.fn(),
    atualizarContagem: vi.fn(),
  }),
}));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  pedir,
}));

const DAQUI_A_HORAS = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();

function caixa(parcial: Partial<SessaoDeCaixa>): SessaoDeCaixa {
  return {
    id: 'c1',
    estado: 'aberta',
    abertaPor: 'Dono',
    abertaEm: new Date().toISOString(),
    expiraEm: DAQUI_A_HORAS,
    fechadaPor: null,
    fechadaEm: null,
    nota: null,
    fundo: 0,
    esperado: 0,
    contado: null,
    diferenca: null,
    ...parcial,
  };
}

function mostrar(papel: Papel, semLigacao = false) {
  // Sem ligação o react-query põe a consulta em pausa em vez de a correr.
  onlineManager.setOnline(!semLigacao);
  const sessao: Sessao = {
    aCarregar: false,
    autenticado: true,
    perfil: { id: 'u1', nome: 'Jorge', papel, dono: papel === 'dono', ativo: true, criadoEm: '' },
    erroDeAcesso: null,
    entrar: vi.fn(),
    sair: vi.fn(),
  };
  /*
   * O `onError` existe para a recusa ficar tratada. Sem ele, o vitest apanha
   * a promessa rejeitada como "unhandled" e falha o teste — mesmo com o ecrã
   * a desenhar exactamente o que se espera.
   */
  const cache = new QueryClient({
    queryCache: new QueryCache({ onError: () => {} }),
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={cache}>
      <ContextoDeSessao.Provider value={sessao}>
        <PortaDoCaixa>
          <p>O balcão</p>
        </PortaDoCaixa>
      </ContextoDeSessao.Provider>
    </QueryClientProvider>,
  );
}

describe('PortaDoCaixa', () => {
  beforeEach(() => {
    pedir.mockReset();
    porEnviar.valor = 0;
  });
  afterEach(() => onlineManager.setOnline(true));

  it('com a caixa fechada, o caixa não passa', async () => {
    pedir.mockResolvedValue(caixa({ estado: 'fechada', id: null }));
    mostrar('caixa');

    expect(await screen.findByText('A caixa está fechada')).toBeInTheDocument();
    expect(screen.queryByText('O balcão')).not.toBeInTheDocument();
  });

  it('e a saída fica à mão, que é a única coisa que lhe resta fazer', async () => {
    pedir.mockResolvedValue(caixa({ estado: 'fechada', id: null }));
    mostrar('caixa');

    await screen.findByText('A caixa está fechada');
    expect(screen.getByRole('button', { name: 'Sair' })).toBeInTheDocument();
  });

  it('com a caixa aberta, entra', async () => {
    pedir.mockResolvedValue(caixa({}));
    mostrar('caixa');

    expect(await screen.findByText('O balcão')).toBeInTheDocument();
  });

  it('uma caixa que diz "aberta" mas já passou da hora não o deixa entrar', async () => {
    const umaHoraAtras = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    pedir.mockResolvedValue(caixa({ expiraEm: umaHoraAtras }));
    mostrar('caixa');

    expect(await screen.findByText('A caixa está fechada')).toBeInTheDocument();
  });

  /*
   * O gerente tem produtos, stock, clientes e fiado para tratar com a caixa
   * fechada. E o dono e quem a abre: barra-lo era trancar a chave do lado de
   * dentro.
   */
  it.each<Papel>(['dono', 'gerente'])('o %s entra com a caixa fechada', async (papel) => {
    pedir.mockResolvedValue(caixa({ estado: 'fechada', id: null }));
    mostrar(papel);

    expect(await screen.findByText('O balcão')).toBeInTheDocument();
    // Nem sequer se pergunta pela caixa: não é dela que depende a entrada.
    expect(pedir).not.toHaveBeenCalled();
  });

  it('sem ligação não fica à espera: deixa passar', async () => {
    /*
     * Esta aplicação vende sem internet e guarda a venda para enviar depois.
     * Sem rede o react-query põe a consulta em pausa, e ela fica "pendente"
     * para sempre — por isso a espera só conta enquanto a pergunta está
     * mesmo a caminho. Trancar o balcão por causa da ligação era fechar a
     * loja na hora em que a rede falha, que é quando ela faz mais falta.
     *
     * A decisão em si — "não se sabe" não é "fechada" — está provada em
     * estadoDaCaixa.test.ts, que é onde ela vive.
     */
    // Em pausa a consulta nem chega a chamar isto; fica aqui só para o fim
    // do teste não deixar nada pendurado.
    pedir.mockResolvedValue(caixa({}));
    mostrar('caixa', true);

    expect(await screen.findByText('O balcão')).toBeInTheDocument();
  });

  /*
   * A fila continua a tentar enquanto esta porta esta fechada -- o provider
   * da sincronizacao esta acima dela. Sem esta linha, as vendas ficavam a
   * bater num 403 de minuto a minuto e o caixa nao tinha por onde saber: a
   * porta barra-o antes do ecra "Por enviar".
   */
  it('e diz o que ficou por enviar, que ele nao tem por onde ver', async () => {
    porEnviar.valor = 3;
    pedir.mockResolvedValue(caixa({ estado: 'fechada', id: null }));
    mostrar('caixa');

    await screen.findByText('A caixa está fechada');
    expect(screen.getByText(/Tem 3 vendas por enviar/)).toBeInTheDocument();
  });

  it('e com uma só não fala no plural', async () => {
    porEnviar.valor = 1;
    pedir.mockResolvedValue(caixa({ estado: 'fechada', id: null }));
    mostrar('caixa');

    await screen.findByText('A caixa está fechada');
    expect(screen.getByText(/Tem 1 venda por enviar/)).toBeInTheDocument();
  });
});
