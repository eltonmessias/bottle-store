import { createContext } from 'react';

export interface EstadoDaSincronizacao {
  /** O dispositivo acha que tem ligação. */
  online: boolean;
  /** Operações à espera de serem enviadas. */
  porEnviar: number;
  /** Operações que o servidor recusou e esperam decisão do utilizador. */
  recusadas: number;
  aSincronizar: boolean;
  /** Força um envio da fila agora. */
  sincronizarAgora: () => Promise<void>;
  /** Volta a ler a contagem da fila (depois de juntar uma operação). */
  atualizarContagem: () => Promise<void>;
}

export const ContextoDeSincronizacao = createContext<EstadoDaSincronizacao | null>(null);
