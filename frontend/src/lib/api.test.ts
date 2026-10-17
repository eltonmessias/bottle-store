import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDaApiError, ErroDeRede, ErroDeSessao, mensagemDoErro, pedir } from './api';

// O cliente da API vai buscar o token ao Supabase; aqui devolve-se um fixo.
// O vi.mock é içado para cima dos imports, por isso o módulo real nunca carrega.
const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('./supabase', () => ({
  supabase: { auth: { getSession } },
}));

/** Resposta pronta a devolver pelo fetch simulado. */
function resposta(estado: number, corpo?: unknown, cabecalhos: Record<string, string> = {}) {
  return {
    ok: estado >= 200 && estado < 300,
    status: estado,
    headers: new Headers(cabecalhos),
    json: async () => corpo,
  } as Response;
}

describe('cliente da API', () => {
  const fetchSimulado = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSimulado);
    getSession.mockResolvedValue({ data: { session: { access_token: 'token-de-teste' } } });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('junta o token ao pedido', async () => {
    fetchSimulado.mockResolvedValue(resposta(200, { conteudo: [] }));

    await pedir('/products');

    const [, opcoes] = fetchSimulado.mock.calls[0] as [string, RequestInit];
    expect((opcoes.headers as Record<string, string>).Authorization).toBe('Bearer token-de-teste');
  });

  it('não manda cabeçalho de autorização quando não há sessão', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    fetchSimulado.mockResolvedValue(resposta(200, {}));

    await pedir('/me');

    const [, opcoes] = fetchSimulado.mock.calls[0] as [string, RequestInit];
    expect((opcoes.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('ignora os parâmetros vazios na query', async () => {
    fetchSimulado.mockResolvedValue(resposta(200, {}));

    await pedir('/products', {
      parametros: { q: '', ativos: true, categoriaId: null, page: 0 },
    });

    const [endereco] = fetchSimulado.mock.calls[0] as [string];
    expect(endereco).toContain('ativos=true');
    expect(endereco).toContain('page=0');
    expect(endereco).not.toContain('q=');
    expect(endereco).not.toContain('categoriaId');
  });

  it('envia o corpo em JSON', async () => {
    fetchSimulado.mockResolvedValue(resposta(201, { id: '1' }));

    await pedir('/sales', { metodo: 'POST', corpo: { id: '1' } });

    const [, opcoes] = fetchSimulado.mock.calls[0] as [string, RequestInit];
    expect((opcoes.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(opcoes.body).toBe('{"id":"1"}');
  });

  it('traduz o erro da API, com a mensagem em Português', async () => {
    fetchSimulado.mockResolvedValue(
      resposta(409, {
        codigo: 'STOCK_INSUFICIENTE',
        mensagem: 'Stock insuficiente para Cigarros SM: existem 10 unidade e foram pedidas 200.',
      }),
    );

    await expect(pedir('/sales', { metodo: 'POST', corpo: {} })).rejects.toSatisfy(
      (erro: unknown) =>
        erro instanceof ErroDaApiError &&
        erro.estado === 409 &&
        erro.eStockInsuficiente &&
        erro.message.includes('Stock insuficiente para Cigarros SM'),
    );
  });

  it('marca o 401 como precisa de iniciar sessão', async () => {
    fetchSimulado.mockResolvedValue(
      resposta(401, { codigo: 'NAO_AUTENTICADO', mensagem: 'Precisa de iniciar sessão.' }),
    );

    const erro = await pedir('/products').catch((causa: unknown) => causa);

    expect(erro).toBeInstanceOf(ErroDaApiError);
    expect((erro as ErroDaApiError).precisaDeIniciarSessao).toBe(true);
  });

  it('marca o 403 como sem permissão', async () => {
    fetchSimulado.mockResolvedValue(
      resposta(403, { codigo: 'SEM_PERMISSAO', mensagem: 'Não tem permissão.' }),
    );

    const erro = await pedir('/reports/daily').catch((causa: unknown) => causa);

    expect((erro as ErroDaApiError).semPermissao).toBe(true);
  });

  it('guarda os detalhes por campo de um erro de validação', async () => {
    fetchSimulado.mockResolvedValue(
      resposta(400, {
        codigo: 'VALIDACAO',
        mensagem: 'Há campos inválidos no pedido.',
        detalhes: { nome: 'O nome do produto é obrigatório.' },
      }),
    );

    const erro = (await pedir('/products', { metodo: 'POST', corpo: {} }).catch(
      (causa: unknown) => causa,
    )) as ErroDaApiError;

    expect(erro.detalhes?.nome).toBe('O nome do produto é obrigatório.');
  });

  it('dá uma mensagem genérica quando o erro não traz JSON', async () => {
    fetchSimulado.mockResolvedValue({
      ok: false,
      status: 502,
      headers: new Headers(),
      json: async () => {
        throw new Error('sem json');
      },
    } as unknown as Response);

    const erro = (await pedir('/products').catch((causa: unknown) => causa)) as ErroDaApiError;

    expect(erro.codigo).toBe('ERRO_DESCONHECIDO');
    expect(erro.message).toContain('Não foi possível completar a operação');
  });

  it('distingue a falta de ligação de um erro do servidor', async () => {
    fetchSimulado.mockRejectedValue(new TypeError('Failed to fetch'));

    const erro = (await pedir('/products').catch((causa: unknown) => causa)) as ErroDeRede;

    expect(erro).toBeInstanceOf(ErroDeRede);
    expect(erro.message).toContain('Sem ligação ao servidor');
  });

  it('aceita uma resposta sem corpo (204)', async () => {
    fetchSimulado.mockResolvedValue(resposta(204, undefined));

    await expect(pedir('/products/1', { metodo: 'DELETE' })).resolves.toBeUndefined();
  });

  it('uma sessão que não se consegue confirmar não é falta de ligação ao servidor', () => {
    // O Supabase está inalcançável: falha a renovação do token, não a API.
    getSession.mockRejectedValue(new TypeError('Failed to fetch'));

    return Promise.all([
      expect(pedir('/me')).rejects.toBeInstanceOf(ErroDeSessao),
      expect(pedir('/me')).rejects.toThrow(/confirmar a sua sessão/),
    ]).then(() => {
      // E nem se chega a bater à porta do servidor.
      expect(fetchSimulado).not.toHaveBeenCalled();
    });
  });

  it('o servidor que não responde continua a ser erro de rede', async () => {
    fetchSimulado.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(pedir('/me')).rejects.toBeInstanceOf(ErroDeRede);
  });
});

describe('mensagemDoErro', () => {
  it('usa a mensagem da API', () => {
    expect(mensagemDoErro(new ErroDaApiError(409, 'CONFLITO', 'Já existe.'))).toBe('Já existe.');
  });

  it('tem uma mensagem para o que não é erro conhecido', () => {
    expect(mensagemDoErro('qualquer coisa')).toBe('Ocorreu um erro inesperado. Tente novamente.');
  });
});
