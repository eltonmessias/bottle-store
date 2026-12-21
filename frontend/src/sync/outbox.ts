import { ErroDaApiError, ErroDeRede, pedir } from '../lib/api';
import type {
  MovimentoDeStock,
  MovimentoParaGravar,
  Venda,
  VendaParaGravar,
} from '../types/dominio';
import { baseLocal, type OperacaoPendente } from './baseLocal';

/**
 * Fila de operações por enviar.
 *
 * Tudo o que muda dados no servidor (vendas e movimentos de stock) entra aqui
 * com o seu uuid. Quando a ligação volta, a fila é enviada pela ordem em que
 * foi criada. Como o id é sempre o mesmo, reenviar nunca duplica: o backend faz
 * upsert e devolve o que já existe.
 */

/** Resultado de uma tentativa de envio da fila. */
export interface ResultadoDaSincronizacao {
  enviadas: number;
  recusadas: number;
  /** Ficou por enviar porque a ligação ainda não voltou. */
  porEnviar: number;
  /** Boas, mas à espera de que o dono abra a caixa. */
  aEsperaDaCaixa: number;
}

const CAMINHOS: Record<OperacaoPendente['tipo'], string> = {
  venda: '/sales',
  movimento: '/stock/movements',
};

/** Põe uma operação na fila (ou atualiza, se já lá estiver com o mesmo id). */
export async function juntarAFila(tipo: 'venda', corpo: VendaParaGravar): Promise<OperacaoPendente>;
export async function juntarAFila(
  tipo: 'movimento',
  corpo: MovimentoParaGravar,
): Promise<OperacaoPendente>;
export async function juntarAFila(
  tipo: OperacaoPendente['tipo'],
  corpo: VendaParaGravar | MovimentoParaGravar,
): Promise<OperacaoPendente> {
  const operacao: OperacaoPendente = {
    id: corpo.id,
    tipo,
    corpo,
    criadaEm: Date.now(),
    tentativas: 0,
  };

  const base = await baseLocal();
  await base.put('outbox', operacao);
  return operacao;
}

/** Operações na fila, da mais antiga para a mais recente. */
export async function operacoesNaFila(): Promise<OperacaoPendente[]> {
  const base = await baseLocal();
  return base.getAllFromIndex('outbox', 'por-criacao');
}

/** Quantas estão à espera de envio (as recusadas não contam). */
export async function quantasPorEnviar(): Promise<number> {
  const fila = await operacoesNaFila();
  return fila.filter((operacao) => !operacao.recusada).length;
}

/** Quantas estão boas mas presas por a caixa estar fechada. */
export async function quantasAEsperaDaCaixa(): Promise<number> {
  const fila = await operacoesNaFila();
  return fila.filter((operacao) => operacao.aEsperaDaCaixa && !operacao.recusada).length;
}

/**
 * Volta a pôr uma recusada na fila.
 *
 * Existe porque a única saída de uma venda recusada era deitá-la fora, e a
 * mercadoria já tinha saído da loja. Recusada por falta de stock — porque
 * outra pessoa vendeu o mesmo entretanto — resolve-se dando entrada do que
 * faltava e carregando aqui.
 */
export async function voltarATentar(id: string): Promise<void> {
  const base = await baseLocal();
  const operacao = await base.get('outbox', id);
  if (!operacao) {
    return;
  }
  await base.put('outbox', {
    ...operacao,
    recusada: false,
    aEsperaDaCaixa: false,
    erro: undefined,
  });
}

/** Tira uma operação da fila — usado para descartar uma recusada. */
export async function descartar(id: string): Promise<void> {
  const base = await baseLocal();
  await base.delete('outbox', id);
}

/** Limpa a fila toda. */
export async function limparFila(): Promise<void> {
  const base = await baseLocal();
  await base.clear('outbox');
}

/**
 * Envia a fila ao servidor.
 *
 * Para à primeira falha de rede — se a ligação caiu, as seguintes também vão
 * falhar e não vale a pena gastar tentativas. Uma recusa do servidor (ex.:
 * stock insuficiente) não é falha de rede: essa operação fica marcada como
 * recusada e a fila continua.
 */
export async function sincronizar(): Promise<ResultadoDaSincronizacao> {
  const base = await baseLocal();
  const fila = await operacoesNaFila();

  let enviadas = 0;
  let recusadas = 0;

  for (const operacao of fila) {
    if (operacao.recusada) {
      recusadas += 1;
      continue;
    }

    try {
      await pedir<Venda | MovimentoDeStock>(CAMINHOS[operacao.tipo], {
        metodo: 'POST',
        corpo: operacao.corpo,
      });
      await base.delete('outbox', operacao.id);
      enviadas += 1;
    } catch (erro) {
      if (erro instanceof ErroDeRede) {
        // Ainda não há ligação: fica tudo para a próxima.
        break;
      }

      /*
       * A caixa fechada é um 403, como a falta de permissão — mas não é a
       * mesma coisa. A venda é boa; o que falta é o dono abrir a caixa.
       * Tratada como "passa quando a sessão voltar", ficava a tentar de
       * minuto a minuto para sempre, e o caixa nem conseguia chegar à fila
       * para ver porquê: a porta da caixa barra-o antes.
       */
      const caixaFechada = erro instanceof ErroDaApiError && erro.eCaixaFechada;

      await base.put('outbox', {
        ...operacao,
        tentativas: operacao.tentativas + 1,
        erro: erro instanceof Error ? erro.message : 'Erro desconhecido.',
        aEsperaDaCaixa: caixaFechada,
        // 401 e 403 passam quando a sessão voltar; o resto é recusa definitiva.
        recusada:
          erro instanceof ErroDaApiError ? erro.estado !== 401 && erro.estado !== 403 : false,
      });
      recusadas += erro instanceof ErroDaApiError && erro.estado >= 400 && !caixaFechada ? 1 : 0;
    }
  }

  return {
    enviadas,
    recusadas,
    porEnviar: await quantasPorEnviar(),
    aEsperaDaCaixa: await quantasAEsperaDaCaixa(),
  };
}
