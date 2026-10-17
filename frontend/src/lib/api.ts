import type { ErroDaApi } from '../types/dominio';
import { supabase } from './supabase';

/**
 * Cliente da API.
 *
 * Junta o JWT a cada pedido e traduz os erros do backend
 * (`{ codigo, mensagem, detalhes }`) numa exceção com a mensagem já em
 * Português, pronta a mostrar ao utilizador.
 */

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api';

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
}

/** Erro de rede: sem ligação, ou o servidor não respondeu. */
export class ErroDeRede extends Error {
  constructor(causa?: unknown) {
    super('Sem ligação ao servidor. A operação fica guardada e é enviada quando voltar.');
    this.name = 'ErroDeRede';
    this.cause = causa;
  }
}

/**
 * Erro a obter a sessão.
 *
 * O token vive no Supabase e renova-se contra ele. Quando essa renovação
 * falha, o problema não é o servidor da loja — e dizer que é manda quem está
 * a resolver isto a olhar para o sítio errado.
 */
export class ErroDeSessao extends Error {
  constructor(causa?: unknown) {
    super(
      'Não foi possível confirmar a sua sessão. Verifique a ligação à internet e entre outra vez.',
    );
    this.name = 'ErroDeSessao';
    this.cause = causa;
  }
}

interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  corpo?: unknown;
  /** Parâmetros de query; os vazios são ignorados. */
  parametros?: Record<string, string | number | boolean | null | undefined>;
}

function construirUrl(caminho: string, parametros?: Opcoes['parametros']): string {
  const url = new URL(`${BASE}${caminho}`, window.location.origin);
  if (parametros) {
    for (const [nome, valor] of Object.entries(parametros)) {
      if (valor !== null && valor !== undefined && valor !== '') {
        url.searchParams.set(nome, String(valor));
      }
    }
  }
  return url.toString();
}

async function cabecalhos(temCorpo: boolean): Promise<HeadersInit> {
  let data;
  try {
    ({ data } = await supabase.auth.getSession());
  } catch (causa) {
    throw new ErroDeSessao(causa);
  }
  const cabecalhos: Record<string, string> = {};

  if (temCorpo) {
    cabecalhos['Content-Type'] = 'application/json';
  }
  if (data.session?.access_token) {
    cabecalhos.Authorization = `Bearer ${data.session.access_token}`;
  }
  return cabecalhos;
}

async function lerErro(resposta: Response): Promise<never> {
  let corpo: ErroDaApi | null = null;
  try {
    corpo = (await resposta.json()) as ErroDaApi;
  } catch {
    // Resposta sem JSON (ex.: um erro do proxy). Fica a mensagem genérica.
  }

  throw new ErroDaApiError(
    resposta.status,
    corpo?.codigo ?? 'ERRO_DESCONHECIDO',
    corpo?.mensagem ?? 'Não foi possível completar a operação. Tente novamente.',
    corpo?.detalhes as Record<string, string> | undefined,
  );
}

/** Faz o pedido e devolve o JSON já com o tipo esperado. */
export async function pedir<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { metodo = 'GET', corpo, parametros } = opcoes;

  // Fora do try de baixo de propósito: ir buscar a sessão é falar com o
  // Supabase, e essa falha não é "o servidor da loja não responde".
  const cabecalhosDoPedido = await cabecalhos(corpo !== undefined);

  let resposta: Response;
  try {
    resposta = await fetch(construirUrl(caminho, parametros), {
      method: metodo,
      headers: cabecalhosDoPedido,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch (causa) {
    throw new ErroDeRede(causa);
  }

  if (!resposta.ok) {
    await lerErro(resposta);
  }

  // 204 e respostas sem corpo.
  if (resposta.status === 204 || resposta.headers.get('Content-Length') === '0') {
    return undefined as T;
  }
  return (await resposta.json()) as T;
}

/** Descarrega um ficheiro da API (ex.: o CSV das vendas). */
export async function descarregar(
  caminho: string,
  nomeSugerido: string,
  parametros?: Opcoes['parametros'],
): Promise<void> {
  const cabecalhosDoPedido = await cabecalhos(false);

  let resposta: Response;
  try {
    resposta = await fetch(construirUrl(caminho, parametros), {
      headers: cabecalhosDoPedido,
    });
  } catch (causa) {
    throw new ErroDeRede(causa);
  }

  if (!resposta.ok) {
    await lerErro(resposta);
  }

  const conteudo = await resposta.blob();
  const endereco = URL.createObjectURL(conteudo);
  const ligacao = document.createElement('a');
  ligacao.href = endereco;
  ligacao.download = nomeDoFicheiro(resposta) ?? nomeSugerido;
  document.body.appendChild(ligacao);
  ligacao.click();
  ligacao.remove();
  URL.revokeObjectURL(endereco);
}

/** Lê o nome do ficheiro do cabeçalho Content-Disposition, se vier. */
function nomeDoFicheiro(resposta: Response): string | null {
  const cabecalho = resposta.headers.get('Content-Disposition');
  const encontrado = cabecalho?.match(/filename="?([^";]+)"?/i);
  return encontrado?.[1] ?? null;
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
