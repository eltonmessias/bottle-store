import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from './supabase';

/**
 * Cliente da API.
 *
 * Fala com o Supabase, mas por fora continua a ser o que sempre foi: um
 * `pedir('/products')` que devolve o JSON com o tipo esperado, e erros já
 * traduzidos com a mensagem em Português.
 *
 * Isso é de propósito. Há 177 chamadas a `pedir()` em 27 ficheiros, mais a
 * fila de operações offline, que guarda caminhos REST no IndexedDB e os
 * reenvia quando a rede volta. Mudar a forma de chamar obrigava a mexer em
 * todos, e a reescrever as operações que já estão guardadas no telemóvel de
 * quem está ao balcão. Mantendo a assinatura, o motor troca-se por baixo.
 *
 * O que está aqui é só encaminhamento: cada caminho vai à função certa. As
 * regras — stock, caixa, permissões, numeração — vivem todas em SQL, onde há
 * 149 afirmações a prová-las. Deste lado não há decisão de negócio nenhuma,
 * e é assim que deve ser: isto corre num telemóvel que qualquer pessoa pode
 * abrir.
 */

/** Erro vindo da API, com o código para o ecrã poder reagir. */
export class ErroDaApiError extends Error {
  readonly estado: number;
  readonly codigo: string;
  readonly detalhes?: Record<string, string>;

  constructor(estado: number, codigo: string, mensagem: string, detalhes?: Record<string, string>) {
    super(mensagem);
    this.name = 'ErroDaApiError';
    this.estado = estado;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }

  /** O stock não dá para a venda. O ecrã do balcão trata este caso à parte. */
  get eStockInsuficiente(): boolean {
    return this.codigo === 'STOCK_INSUFICIENTE';
  }

  /** A sessão caiu ou a conta não tem acesso à loja. */
  get precisaDeIniciarSessao(): boolean {
    return this.estado === 401;
  }

  get semPermissao(): boolean {
    return this.estado === 403;
  }

  /** A caixa está fechada: a sessão serve, o que não abre é a porta. */
  get eCaixaFechada(): boolean {
    return this.codigo === 'CAIXA_FECHADA';
  }
}

/** Erro de rede: sem ligação, ou o servidor não respondeu. */
export class ErroDeRede extends Error {
  constructor(causa?: unknown) {
    super('Sem ligação ao servidor. A operação fica guardada e é enviada quando voltar.');
    this.name = 'ErroDeRede';
    this.cause = causa;
  }
}

/** A sessão expirou, ou não há nenhuma. */
export class ErroDeSessao extends Error {
  constructor(causa?: unknown) {
    super('A sua sessão terminou. Entre outra vez.');
    this.name = 'ErroDeSessao';
    this.cause = causa;
  }
}

interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  corpo?: unknown;
  /** Só a entrada: o único pedido que se faz sem sessão. */
  semToken?: boolean;
  /** Parâmetros de query; os vazios são ignorados. */
  parametros?: Record<string, string | number | boolean | null | undefined>;
}

type Parametros = NonNullable<Opcoes['parametros']>;

/**
 * Traduz um erro do Postgres no nosso.
 *
 * O código de negócio viaja no `hint` do RAISE — é lá que as funções põem
 * STOCK_INSUFICIENTE ou CAIXA_FECHADA. O `code` é o SQLSTATE, e é dele que
 * sai o estado HTTP: o 42501 é uma recusa de permissão (403), e é o que a
 * caixa fechada usa de propósito, para o ecrã não andar a tentar autenticar
 * outra vez numa porta que não se abre com credenciais.
 */
function doPostgres(erro: PostgrestError): never {
  const codigo = erro.hint ?? 'ERRO_DESCONHECIDO';
  let estado = 400;
  if (erro.code === '42501') {
    estado = 403;
  } else if (erro.code === 'PGRST301' || erro.code === '42P01') {
    // Token inválido, ou a função não existe porque as migrações não correram.
    estado = erro.code === 'PGRST301' ? 401 : 500;
  } else if (erro.code === '23505' || erro.code === '23514') {
    estado = 409;
  }

  throw new ErroDaApiError(
    estado,
    codigo,
    erro.message || 'Não foi possível completar a operação. Tente novamente.',
    undefined,
  );
}

/** Chama uma função no Supabase e devolve o que ela deu. */
async function chamar<T>(nome: string, argumentos: Record<string, unknown> = {}): Promise<T> {
  let resposta;
  try {
    resposta = await supabase.rpc(nome, argumentos);
  } catch (causa) {
    // O supabase-js só lança assim quando o pedido nem saiu.
    throw new ErroDeRede(causa);
  }

  if (resposta.error) {
    doPostgres(resposta.error);
  }
  return resposta.data as T;
}

/** Converte um parâmetro de query em número, se vier. */
function numero(valor: unknown, omissao: number): number {
  const convertido = Number(valor);
  return Number.isFinite(convertido) ? convertido : omissao;
}

function texto(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  return String(valor);
}

function booleano(valor: unknown): boolean | null {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  return valor === true || valor === 'true';
}

/** O id no fim do caminho: /products/abc-123 dá abc-123. */
function idDe(caminho: string, posicao = 2): string {
  return caminho.split('/')[posicao] ?? '';
}

/**
 * O encaminhador.
 *
 * Uma tabela e não um `if` atrás do outro, para se poder ler de uma vez o que
 * existe e o que falta. Cada entrada é um caminho (com `:id` onde há um) e um
 * método; o resto é a chamada à função que impõe as regras.
 */
async function encaminhar(
  caminho: string,
  metodo: string,
  corpo: unknown,
  p: Parametros,
): Promise<unknown> {
  const chave = `${metodo} ${caminho.replace(/\/[0-9a-f-]{8,}/gi, '/:id')}`;

  switch (chave) {
    // ------------------------------------------------------------- entrada
    case 'POST /auth/login': {
      const { email, password } = corpo as { email: string; password: string };
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        // 400 do Auth com credenciais erradas; a mensagem dele vem em
        // Inglês, e a tradução é a mesma que o backend dava.
        throw new ErroDaApiError(
          error.status === 400 ? 401 : (error.status ?? 400),
          error.status === 400 ? 'CREDENCIAIS_INVALIDAS' : 'ERRO_DE_ENTRADA',
          error.status === 400
            ? 'Email ou password errados.'
            : 'Não foi possível entrar. Tente outra vez.',
        );
      }
      const perfil = await chamar('eu');
      if (!perfil) {
        // Entrou no Auth mas não tem linha de utilizador, ou perdeu o acesso.
        await supabase.auth.signOut();
        throw new ErroDaApiError(
          403,
          'SEM_ACESSO',
          'Esta conta não tem acesso a nenhuma loja. Fale com o dono.',
        );
      }
      return {
        token: data.session?.access_token,
        expiraEm: new Date((data.session?.expires_at ?? 0) * 1000).toISOString(),
        perfil,
      };
    }

    case 'GET /me':
      return chamar('eu');

    case 'PUT /me/password': {
      const { password } = corpo as { password: string };
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        throw new ErroDaApiError(
          error.status ?? 400,
          'PASSWORD_RECUSADA',
          'Não foi possível mudar a password. Use pelo menos 10 caracteres.',
        );
      }
      return undefined;
    }

    // ------------------------------------------------------------ produtos
    case 'GET /products':
      return chamar('listar_produtos', {
        q: texto(p.q),
        categoria_id: texto(p.categoriaId),
        ativos: booleano(p.ativos),
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 50),
      });

    case 'GET /products/:id':
      return chamar('produto_por_id', { produto_id: idDe(caminho) });

    case 'POST /products':
      return chamar('gravar_produto', { pedido: corpo });

    case 'PUT /products/:id':
      return chamar('gravar_produto', {
        pedido: { ...(corpo as object), id: idDe(caminho) },
      });

    case 'DELETE /products/:id':
      return chamar('mudar_estado_do_produto', { produto_id: idDe(caminho), ativo: false });

    case 'POST /products/:id/reactivate':
      return chamar('mudar_estado_do_produto', { produto_id: idDe(caminho), ativo: true });

    // ---------------------------------------------------------- categorias
    case 'GET /categories':
      return chamar('listar_categorias', {
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 100),
      });

    case 'POST /categories':
      return chamar('criar_categoria', { nome: (corpo as { nome: string }).nome });

    // ------------------------------------------------------------ clientes
    case 'GET /customers':
      return chamar('listar_clientes', {
        q: texto(p.q),
        ativos: booleano(p.ativos),
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 50),
      });

    case 'GET /customers/:id':
      return chamar('cliente_por_id', { cliente_id: idDe(caminho) });

    case 'POST /customers':
      return chamar('gravar_cliente', { pedido: corpo });

    case 'PUT /customers/:id':
      return chamar('gravar_cliente', { pedido: { ...(corpo as object), id: idDe(caminho) } });

    case 'DELETE /customers/:id':
      return chamar('mudar_estado_do_cliente', { cliente_id: idDe(caminho), ativo: false });

    case 'POST /customers/:id/reactivate':
      return chamar('mudar_estado_do_cliente', { cliente_id: idDe(caminho), ativo: true });

    // -------------------------------------------------------------- vendas
    case 'GET /sales':
      return chamar('listar_vendas', {
        de: texto(p.de),
        ate: texto(p.ate),
        estado: texto(p.estado),
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 50),
      });

    case 'GET /sales/summary':
      return chamar('resumo_de_vendas', { de: texto(p.de), ate: texto(p.ate) });

    case 'GET /sales/:id':
      return chamar('venda_por_id', { venda_id: idDe(caminho) });

    case 'POST /sales':
      return chamar('registar_venda', { pedido: corpo });

    case 'POST /sales/:id/cancel':
      return chamar('cancelar_venda', {
        venda_id: idDe(caminho),
        motivo: (corpo as { motivo?: string } | undefined)?.motivo ?? null,
      });

    // --------------------------------------------------------------- stock
    case 'GET /stock':
      return chamar('listar_stock', {
        apenas_ativos: booleano(p.ativos) ?? true,
        abaixo_do_minimo: booleano(p.abaixoDoMinimo) ?? false,
        q: texto(p.q),
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 50),
      });

    case 'POST /stock/movements':
      return chamar('mover_stock', { pedido: corpo });

    case 'GET /stock/movements/:id':
      return chamar('movimentos_do_produto', {
        produto_id: idDe(caminho, 3),
        pagina: numero(p.page, 0),
        tamanho: numero(p.size, 50),
      });

    // --------------------------------------------------------------- fiado
    case 'GET /credit/debts':
      return chamar('dividas');

    case 'GET /credit/customers/:id':
      return chamar('divida_do_cliente', { cliente_id: idDe(caminho, 3) });

    case 'POST /credit/payments':
      return chamar('receber_pagamento', { pedido: corpo });

    // ---------------------------------------------------------- relatórios
    case 'GET /reports/daily':
      return chamar('relatorio_diario', { de: texto(p.de), ate: texto(p.ate) });

    case 'GET /reports/full':
      return chamar('relatorio_completo', { de: texto(p.de), ate: texto(p.ate) });

    case 'GET /reports/top-products':
      return chamar('produtos_mais_vendidos', {
        de: texto(p.de),
        ate: texto(p.ate),
        limite: numero(p.limite, 10),
      });

    case 'GET /reports/stock-value':
      return chamar('valor_do_stock', { apenas_ativos: booleano(p.ativos) ?? true });

    // ----------------------------------------------------- sessão de caixa
    case 'GET /cash-session':
      return chamar('sessao_de_caixa');

    // A nota e as horas vêm em `parametros` e não no corpo — é assim que os
    // hooks da caixa chamam, e lê-los do corpo dava sempre nulo: o dono
    // escolhia três horas e esticava uma, sem nada no ecrã a dizê-lo.
    case 'POST /cash-session':
      return chamar('abrir_caixa', { nota: texto(p.nota), fundo: numero(p.fundo, 0) });

    case 'POST /cash-session/extend':
      return chamar('esticar_caixa', { horas: numero(p.horas, 1) });

    case 'POST /cash-session/close':
      // O contado pode mesmo não vir: fechar sem contar é diferente de
      // contar zero, e o servidor guarda a diferença entre as duas coisas.
      return chamar('fechar_caixa', {
        nota: texto(p.nota),
        contado: p.contado === undefined || p.contado === null ? null : numero(p.contado, 0),
      });

    case 'GET /cash-session/history':
      return chamar('historico_de_caixa', { limite: numero(p.limite, 30) });

    // --------------------------------------------------------- utilizadores
    case 'GET /profiles':
      return chamar('listar_perfis');

    case 'POST /profiles':
      // Criar um utilizador precisa da chave de serviço, que nunca pode estar
      // aqui. Vai à Edge Function, que a tem e que confirma do lado dela que
      // quem pede é dono.
      return naFuncao('criar-utilizador', comoCorpo(corpo));

    case 'PUT /profiles/:id/papel':
      return chamar('mudar_papel', { utilizador_id: idDe(caminho), papel: texto(p.papel) });

    case 'DELETE /profiles/:id':
      return chamar('mudar_acesso', { utilizador_id: idDe(caminho), ativo: false });

    case 'POST /profiles/:id/reactivate':
      return chamar('mudar_acesso', { utilizador_id: idDe(caminho), ativo: true });

    case 'PUT /profiles/:id/password':
      return naFuncao('repor-password', {
        utilizadorId: idDe(caminho),
        ...(corpo as object),
      });

    default:
      // Um caminho que ninguém encaminhou é um erro de programação, não do
      // utilizador. Dizer qual é poupa meia hora a quem o for procurar.
      throw new ErroDaApiError(
        500,
        'CAMINHO_NAO_ENCAMINHADO',
        `O caminho ${chave} não está ligado a nenhuma função.`,
      );
  }
}

/**
 * O corpo do pedido como objeto.
 *
 * O `pedir` recebe o corpo como `unknown`, porque cada caminho tem a sua
 * forma; quem chama uma Edge Function é que sabe que ali vai um objeto.
 */
function comoCorpo(corpo: unknown): Record<string, unknown> {
  return corpo && typeof corpo === 'object' ? (corpo as Record<string, unknown>) : {};
}

/**
 * A recusa que a Edge Function escreveu.
 *
 * Quando o estado não é 2xx, o `supabase-js` põe `data` a nulo e guarda a
 * resposta inteira no `context` do erro. Lê-la de `data`, como aqui se fazia,
 * dava sempre `{}` — e o dono via "Não foi possível completar a operação" em
 * vez de "Já existe uma conta com este email" ou de quantos caracteres a
 * password precisa. A função dizia-o; era a app que não o abria.
 */
async function recusaDaFuncao(
  erro: unknown,
  dados: unknown,
): Promise<{ estado: number; codigo?: string; mensagem?: string }> {
  const contexto = (erro as { context?: unknown }).context;
  if (contexto instanceof Response) {
    try {
      const corpo = (await contexto.clone().json()) as {
        codigo?: string;
        mensagem?: string;
        error?: string;
        message?: string;
      };
      if (corpo.mensagem) {
        return { estado: contexto.status, codigo: corpo.codigo, mensagem: corpo.mensagem };
      }
      // Não é uma recusa nossa — é a plataforma, ou a função a rebentar antes
      // de poder responder. Dizer o estado e o que lá vier é melhor do que o
      // "não foi possível" que não deixa ninguém seguir em frente.
      const dito = corpo.error ?? corpo.message;
      return {
        estado: contexto.status,
        codigo: corpo.codigo,
        mensagem: dito ? `${dito} (${contexto.status})` : undefined,
      };
    } catch {
      // Uma recusa da plataforma (função não publicada, por exemplo) não traz
      // JSON nenhum; fica-se pelo estado, que já diz alguma coisa.
      return { estado: contexto.status };
    }
  }
  /*
   * Sem `context` nao houve resposta nenhuma: o pedido nao chegou a sair do
   * aparelho. E quase sempre o browser a recusa-lo por causa da pergunta que
   * faz antes (o OPTIONS), e nesse caso nada aparece nos logs do servidor --
   * o que torna isto muito dificil de perceber se a app so disser "falhou".
   */
  const corpo = (dados ?? {}) as { codigo?: string; mensagem?: string };
  if (!corpo.mensagem) {
    return {
      estado: 0,
      codigo: 'PEDIDO_NAO_SAIU',
      mensagem:
        'O pedido não chegou a sair deste aparelho — o servidor nunca o recebeu. ' +
        'Verifique a ligação; se ela estiver boa, é a função que o browser está a recusar.',
    };
  }
  return { estado: 400, ...corpo };
}

/** Chama uma Edge Function, que é onde vive o que precisa da chave de serviço. */
async function naFuncao(nome: string, corpo: Record<string, unknown>): Promise<unknown> {
  let resposta;
  try {
    resposta = await supabase.functions.invoke(nome, { body: corpo });
  } catch (causa) {
    throw new ErroDeRede(causa);
  }

  if (resposta.error) {
    const recusa = await recusaDaFuncao(resposta.error, resposta.data);
    // O 404 vem da plataforma, não da função: o "Requested function was not
    // found" dela não diz a ninguém o que fazer a seguir, e isto diz.
    const naoPublicada = recusa.estado === 404 && !recusa.codigo;
    if (naoPublicada) {
      throw new ErroDaApiError(
        404,
        'FUNCAO_NAO_PUBLICADA',
        `A função "${nome}" ainda não está publicada no Supabase. Veja o guia em docs/.`,
      );
    }
    throw new ErroDaApiError(
      recusa.estado,
      recusa.codigo ?? 'ERRO_DESCONHECIDO',
      recusa.mensagem ?? 'Não foi possível completar a operação. Tente novamente.',
    );
  }
  return resposta.data;
}

/** Faz o pedido e devolve o JSON já com o tipo esperado. */
export async function pedir<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { metodo = 'GET', corpo, parametros = {}, semToken = false } = opcoes;

  // A entrada é o único pedido que se faz sem sessão; os outros sem ela iam
  // levar um 401 e dar a volta pela mensagem errada. Numa rede fraca, esperar
  // por um erro que já se sabe é o que mais custa a quem está ao balcão.
  if (!semToken) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      throw new ErroDeSessao();
    }
  }

  return (await encaminhar(caminho, metodo, corpo, parametros)) as T;
}

/**
 * Descarrega um ficheiro (o CSV das vendas).
 *
 * Deixou de ser um pedido a um endpoint que devolvia o ficheiro: o CSV vem
 * como texto de uma função e é aqui que se transforma em descarga. Com um
 * token no cabeçalho não se faz um download com um simples link, e isto evita
 * ter de assinar um pedido à parte só para isso.
 */
export async function descarregar(
  caminho: string,
  nomeSugerido: string,
  parametros?: Opcoes['parametros'],
): Promise<void> {
  if (!caminho.startsWith('/reports/export')) {
    throw new ErroDaApiError(
      500,
      'CAMINHO_NAO_ENCAMINHADO',
      `Não há descarga ligada a ${caminho}.`,
    );
  }

  const p = parametros ?? {};
  const csv = await chamar<string>('vendas_em_csv', { de: texto(p.de), ate: texto(p.ate) });

  // O BOM é o que faz o Excel abrir os acentos como deve ser. Sem ele, "Cartão"
  // chega como "CartÃ£o" e a loja acha que o relatório está estragado.
  const conteudo = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const endereco = URL.createObjectURL(conteudo);
  const ligacao = document.createElement('a');
  ligacao.href = endereco;
  ligacao.download = nomeSugerido;
  document.body.appendChild(ligacao);
  ligacao.click();
  ligacao.remove();
  URL.revokeObjectURL(endereco);
}

/** Mensagem a mostrar ao utilizador, venha o erro de onde vier. */
export function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDaApiError || erro instanceof ErroDeRede) {
    return erro.message;
  }
  if (erro instanceof Error && erro.message) {
    return erro.message;
  }
  return 'Ocorreu um erro inesperado. Tente novamente.';
}
