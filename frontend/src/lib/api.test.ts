import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDaApiError, ErroDeRede, ErroDeSessao, mensagemDoErro, pedir } from './api';

/**
 * O que este ficheiro testa mudou de assunto.
 *
 * Antes testava mecânica HTTP: o cabeçalho Authorization, a query string, o
 * corpo em JSON. Nada disso existe agora — o supabase-js é que faz os
 * pedidos, e testar isso era testar a biblioteca de outra pessoa.
 *
 * O que ficou nosso, e é o que se testa aqui, é o encaminhamento (cada
 * caminho tem de ir à função certa, com os argumentos certos) e a tradução
 * dos erros do Postgres. Um argumento trocado aqui é uma regra que corre
 * sobre os dados errados, e não dá erro nenhum.
 */

const { rpc, invoke, getSession, signInWithPassword, updateUser, signOut } = vi.hoisted(() => ({
  rpc: vi.fn(),
  invoke: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: {
    rpc,
    functions: { invoke },
    auth: { getSession, signInWithPassword, updateUser, signOut },
  },
}));

/** O que o supabase-js devolve quando corre bem. */
function deu(dados: unknown) {
  return { data: dados, error: null };
}

/** Um erro do Postgres, como o PostgREST o entrega. */
function erroDoPostgres(code: string, message: string, hint: string | null = null) {
  return { data: null, error: { code, message, hint, details: null, name: 'PostgrestError' } };
}

describe('o encaminhador', () => {
  beforeEach(() => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'abc' } } });
    rpc.mockResolvedValue(deu({}));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('manda a lista de produtos à função certa, com os parâmetros convertidos', async () => {
    await pedir('/products', {
      parametros: { q: 'cerveja', categoriaId: '', ativos: true, page: 2, size: 20 },
    });

    expect(rpc).toHaveBeenCalledWith('listar_produtos', {
      q: 'cerveja',
      // O vazio tem de chegar como null e não como '': um ilike '%%' passava
      // a devolver tudo em vez de não filtrar nada, e ninguém dava por isso.
      categoria_id: null,
      ativos: true,
      pagina: 2,
      tamanho: 20,
    });
  });

  it('tira o id do caminho e passa-o como argumento', async () => {
    await pedir('/products/3f2a1b4c-0000-0000-0000-000000000001');

    expect(rpc).toHaveBeenCalledWith('produto_por_id', {
      produto_id: '3f2a1b4c-0000-0000-0000-000000000001',
    });
  });

  it('a venda vai inteira para o registar_venda', async () => {
    const carrinho = { id: 'v1', formaPagamento: 'dinheiro', itens: [] };
    await pedir('/sales', { metodo: 'POST', corpo: carrinho });

    expect(rpc).toHaveBeenCalledWith('registar_venda', { pedido: carrinho });
  });

  it('o PUT de um produto junta o id do caminho ao corpo', async () => {
    await pedir('/products/aaaaaaaa-0000-0000-0000-000000000002', {
      metodo: 'PUT',
      corpo: { nome: '2M' },
    });

    expect(rpc).toHaveBeenCalledWith('gravar_produto', {
      pedido: { nome: '2M', id: 'aaaaaaaa-0000-0000-0000-000000000002' },
    });
  });

  it('apagar é desativar, nunca apagar', async () => {
    await pedir('/products/aaaaaaaa-0000-0000-0000-000000000003', { metodo: 'DELETE' });

    expect(rpc).toHaveBeenCalledWith('mudar_estado_do_produto', {
      produto_id: 'aaaaaaaa-0000-0000-0000-000000000003',
      ativo: false,
    });
  });

  it('o id do meio do caminho também se apanha', async () => {
    // /stock/movements/<id> e /credit/customers/<id> têm o id na quarta
    // posição, não na terceira. Trocá-las dava uma consulta sobre um id vazio.
    await pedir('/stock/movements/bbbbbbbb-0000-0000-0000-000000000004');
    expect(rpc).toHaveBeenCalledWith('movimentos_do_produto', {
      produto_id: 'bbbbbbbb-0000-0000-0000-000000000004',
      pagina: 0,
      tamanho: 50,
    });

    await pedir('/credit/customers/cccccccc-0000-0000-0000-000000000005');
    expect(rpc).toHaveBeenCalledWith('divida_do_cliente', {
      cliente_id: 'cccccccc-0000-0000-0000-000000000005',
    });
  });

  it('criar um utilizador vai à Edge Function e não à base', async () => {
    invoke.mockResolvedValue(deu({ id: 'u1' }));

    await pedir('/profiles', {
      metodo: 'POST',
      corpo: { email: 'ana@loja.co.mz', password: 'umaPasswordLonga', nome: 'Ana', papel: 'caixa' },
    });

    // A chave de serviço nunca pode estar no telemóvel: criar contas é o
    // único caminho que sai da base para uma função do lado do servidor.
    expect(invoke).toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith('criar_utilizador', expect.anything());
  });

  /*
   * Quando o estado não é 2xx, o supabase-js põe `data` a nulo e mete a
   * resposta inteira no `context` do erro. Ler de `data` dava sempre vazio, e
   * o dono via a mensagem genérica em vez da que a função escreveu.
   */
  function recusaDaFuncao(estado: number, corpo: unknown) {
    return {
      data: null,
      error: Object.assign(new Error('Edge Function returned a non-2xx status code'), {
        context: new Response(JSON.stringify(corpo), { status: estado }),
      }),
    };
  }

  it('a recusa da Edge Function chega ao ecrã com as palavras dela', async () => {
    invoke.mockResolvedValue(
      recusaDaFuncao(409, {
        codigo: 'EMAIL_EM_USO',
        mensagem: 'Já existe uma conta com este email.',
      }),
    );

    const erro = (await pedir('/profiles', {
      metodo: 'POST',
      corpo: { email: 'ana@loja.co.mz', password: 'umaPasswordLonga', nome: 'Ana' },
    }).catch((causa) => causa)) as ErroDaApiError;

    expect(erro).toBeInstanceOf(ErroDaApiError);
    expect(erro.estado).toBe(409);
    expect(erro.codigo).toBe('EMAIL_EM_USO');
    expect(erro.message).toBe('Já existe uma conta com este email.');
  });

  it('e uma função que não está publicada diz isso, em vez de um erro qualquer', async () => {
    // O 404 da plataforma não traz {codigo, mensagem}: traz o JSON dela.
    invoke.mockResolvedValue(
      recusaDaFuncao(404, { code: 'NOT_FOUND', message: 'Requested function was not found' }),
    );

    const erro = (await pedir('/profiles', {
      metodo: 'POST',
      corpo: { email: 'ana@loja.co.mz', password: 'umaPasswordLonga', nome: 'Ana' },
    }).catch((causa) => causa)) as ErroDaApiError;

    expect(erro.codigo).toBe('FUNCAO_NAO_PUBLICADA');
    expect(erro.message).toContain('criar-utilizador');
  });

  it('um pedido que o browser recusa diz que nunca chegou a sair', async () => {
    /*
     * O `functions.invoke` nao lanca quando o `fetch` falha: devolve o erro
     * sem `context`, porque nao houve resposta nenhuma. Era aqui que a app
     * dizia "nao foi possivel completar a operacao" -- e um pedido travado
     * pelo browser nao aparece nos logs do servidor, por isso essa frase nao
     * deixava ninguem seguir em frente.
     */
    invoke.mockResolvedValue({ data: null, error: new TypeError('Failed to fetch') });

    const erro = (await pedir('/profiles', {
      metodo: 'POST',
      corpo: { email: 'ana@loja.co.mz', password: 'umaPasswordLonga', nome: 'Ana' },
    }).catch((causa) => causa)) as ErroDaApiError;

    expect(erro.codigo).toBe('PEDIDO_NAO_SAIU');
    expect(erro.message).toContain('nunca o recebeu');
  });

  it('um caminho não ligado dá um erro que diz qual é', async () => {
    const erro = (await pedir('/inventado').catch((causa) => causa)) as ErroDaApiError;

    expect(erro).toBeInstanceOf(ErroDaApiError);
    expect(erro.codigo).toBe('CAMINHO_NAO_ENCAMINHADO');
    expect(erro.message).toContain('/inventado');
  });
});

describe('a tradução dos erros', () => {
  beforeEach(() => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'abc' } } });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('o código de negócio vem no hint', async () => {
    rpc.mockResolvedValue(
      erroDoPostgres(
        'P0001',
        'Stock insuficiente para Cigarros SM: existem 10 unidade e foram pedidas 200.',
        'STOCK_INSUFICIENTE',
      ),
    );

    const erro = (await pedir('/sales', { metodo: 'POST', corpo: {} }).catch(
      (causa) => causa,
    )) as ErroDaApiError;

    expect(erro.eStockInsuficiente).toBe(true);
    expect(erro.message).toContain('Stock insuficiente para Cigarros SM');
  });

  it('o 42501 é uma recusa de permissão, e sai 403', async () => {
    rpc.mockResolvedValue(erroDoPostgres('42501', 'Os relatorios sao do dono.', 'SEM_PERMISSAO'));

    const erro = (await pedir('/reports/daily').catch((causa) => causa)) as ErroDaApiError;

    expect(erro.semPermissao).toBe(true);
    expect(erro.estado).toBe(403);
  });

  it('a caixa fechada é 403 e não 401', async () => {
    rpc.mockResolvedValue(
      erroDoPostgres('42501', 'A caixa está fechada. Peça ao dono para a abrir.', 'CAIXA_FECHADA'),
    );

    const erro = (await pedir('/sales', { metodo: 'POST', corpo: {} }).catch(
      (causa) => causa,
    )) as ErroDaApiError;

    // Um 401 punha o ecrã a tentar autenticar outra vez, em ciclo, por uma
    // porta que não se abre com credenciais nenhumas.
    expect(erro.eCaixaFechada).toBe(true);
    expect(erro.estado).toBe(403);
    expect(erro.precisaDeIniciarSessao).toBe(false);
  });

  it('um token inválido é 401', async () => {
    rpc.mockResolvedValue(erroDoPostgres('PGRST301', 'JWT expired'));

    const erro = (await pedir('/me').catch((causa) => causa)) as ErroDaApiError;

    expect(erro.precisaDeIniciarSessao).toBe(true);
  });

  it('uma função que não existe é do nosso lado, e sai 500', async () => {
    // Acontece quando as migrações não correram no projeto. Dizer 400 fazia o
    // ecrã culpar quem está ao balcão por uma migração que falta.
    rpc.mockResolvedValue(
      erroDoPostgres('42P01', 'relation "public.listar_produtos" does not exist'),
    );

    const erro = (await pedir('/products').catch((causa) => causa)) as ErroDaApiError;

    expect(erro.estado).toBe(500);
  });

  it('sem código conhecido fica uma mensagem que se pode mostrar', async () => {
    rpc.mockResolvedValue(erroDoPostgres('XX000', ''));

    const erro = (await pedir('/me').catch((causa) => causa)) as ErroDaApiError;

    expect(erro.codigo).toBe('ERRO_DESCONHECIDO');
    expect(erro.message).toContain('Não foi possível completar a operação');
  });

  it('o pedido que nem sai é erro de rede', async () => {
    rpc.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(pedir('/me')).rejects.toBeInstanceOf(ErroDeRede);
  });
});

describe('a sessão', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('sem sessão, nem se bate à porta do servidor', async () => {
    getSession.mockResolvedValue({ data: { session: null } });

    await expect(pedir('/me')).rejects.toBeInstanceOf(ErroDeSessao);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('a entrada é o único pedido que passa sem sessão', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    signInWithPassword.mockResolvedValue(
      deu({ session: { access_token: 'novo', expires_at: 1800000000 } }),
    );
    rpc.mockResolvedValue(deu({ id: 'u1', nome: 'Maria', papel: 'dono', dono: true }));

    const entrada = await pedir<{ token: string; perfil: { nome: string } }>('/auth/login', {
      metodo: 'POST',
      semToken: true,
      corpo: { email: 'a@b.c', password: 'x' },
    });

    expect(entrada.token).toBe('novo');
    expect(entrada.perfil.nome).toBe('Maria');
  });

  it('credenciais erradas dão a mesma mensagem, em Português', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { status: 400, message: 'Invalid login credentials' },
    });

    const erro = (await pedir('/auth/login', {
      metodo: 'POST',
      semToken: true,
      corpo: { email: 'a@b.c', password: 'errada' },
    }).catch((causa) => causa)) as ErroDaApiError;

    expect(erro.message).toBe('Email ou password errados.');
    expect(erro.estado).toBe(401);
  });

  it('entrar sem acesso a nenhuma loja fecha a sessão outra vez', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    signInWithPassword.mockResolvedValue(
      deu({ session: { access_token: 'novo', expires_at: 1800000000 } }),
    );
    // Autenticou-se no Auth, mas o eu() não devolve nada: a conta existe e a
    // loja é que não a conhece. Deixá-lo autenticado dava uma aplicação
    // vazia sem explicação nenhuma.
    rpc.mockResolvedValue(deu(null));

    const erro = (await pedir('/auth/login', {
      metodo: 'POST',
      semToken: true,
      corpo: { email: 'a@b.c', password: 'x' },
    }).catch((causa) => causa)) as ErroDaApiError;

    expect(erro.codigo).toBe('SEM_ACESSO');
    expect(signOut).toHaveBeenCalled();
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
