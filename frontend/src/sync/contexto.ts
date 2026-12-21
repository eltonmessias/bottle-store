import { createContext } from 'react';

export interface EstadoDaSincronizacao {
  /** O dispositivo acha que tem ligação. */
  online: boolean;
  /** Operações à espera de serem enviadas. */
  porEnviar: number;
  /** Operações que o servidor recusou e esperam decisão do utilizador. */
  recusadas: number;
  /**
   * Operações boas, presas porque a caixa está fechada.
   *
   * Contam-se à parte das recusadas: não há nada de errado com elas, e quem
   * as destrava é o dono ao abrir a caixa.
   */
  aEsperaDaCaixa: number;
  aSincronizar: boolean;
  /** Força um envio da fila agora. */
  sincronizarAgora: () => Promise<void>;
  /** Volta a ler a contagem da fila (depois de juntar uma operação). */
  atualizarContagem: () => Promise<void>;
}

export const ContextoDeSincronizacao = createContext<EstadoDaSincronizacao | null>(null);
