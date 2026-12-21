import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { MovimentoParaGravar, VendaParaGravar } from '../types/dominio';

/**
 * Base local do dispositivo (IndexedDB).
 *
 * Guarda duas coisas:
 * - a fila de operações por enviar (vendas e movimentos feitos sem ligação);
 * - a cache das leituras do servidor, para a app abrir com dados mesmo offline.
 *
 * O stock nunca é guardado como contador: o que fica aqui é a operação, com o
 * seu uuid, e é o servidor que soma tudo quando a fila for enviada.
 */

/**
 * Nome técnico da base no dispositivo. NÃO mudar: as vendas feitas offline
 * ficam guardadas com este nome, e trocá-lo faria a app abrir uma base vazia —
 * perdendo o que ainda estivesse por enviar.
 */
export const NOME_DA_BASE = 'bottle-store';
const VERSAO = 1;

/** Uma operação à espera de ser enviada. */
export interface OperacaoPendente {
  /** O mesmo uuid que vai no pedido: reenviar não duplica. */
  id: string;
  tipo: 'venda' | 'movimento';
  corpo: VendaParaGravar | MovimentoParaGravar;
  criadaEm: number;
  tentativas: number;
  /** Mensagem da última falha. */
  erro?: string;
  /**
   * O servidor recusou por uma razão que não passa com o tempo (ex.: stock
   * insuficiente). Não se tenta outra vez sozinho: fica à espera do
   * utilizador.
   */
  recusada?: boolean;
  /**
   * O servidor recusou porque a caixa está fechada.
   *
   * Não é recusa: a venda é boa e entra assim que o dono abrir a caixa. Mas
   * também não é "ainda não há rede" — ficava a tentar de minuto a minuto,
   * para sempre, sem nada no ecrã a dizer porquê. Fica neste estado para o
   * caixa poder ver que a venda está à espera de alguém, e de quem.
   */
  aEsperaDaCaixa?: boolean;
}

interface EsquemaLocal extends DBSchema {
  outbox: {
    key: string;
    value: OperacaoPendente;
    indexes: { 'por-criacao': number };
  };
  cache: {
    key: string;
    value: { chave: string; valor: unknown; gravadoEm: number };
  };
}

let ligacao: Promise<IDBPDatabase<EsquemaLocal>> | null = null;

export function baseLocal(): Promise<IDBPDatabase<EsquemaLocal>> {
  ligacao ??= openDB<EsquemaLocal>(NOME_DA_BASE, VERSAO, {
    upgrade(base) {
      const outbox = base.createObjectStore('outbox', { keyPath: 'id' });
      outbox.createIndex('por-criacao', 'criadaEm');

      base.createObjectStore('cache', { keyPath: 'chave' });
    },
  });
  return ligacao;
}

/** Fecha a ligação. Usado nos testes, entre casos. */
export async function fecharBaseLocal(): Promise<void> {
  if (ligacao) {
    (await ligacao).close();
    ligacao = null;
  }
}
