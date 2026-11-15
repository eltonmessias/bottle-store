import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { baseLocal } from './baseLocal';

/**
 * Guarda a cache das leituras do servidor na base local.
 *
 * É isto que faz a app abrir com os produtos e o stock já lá, mesmo sem
 * ligação: o que o servidor devolveu da última vez fica no dispositivo.
 */

const CHAVE = 'cache-do-servidor';

/** Quanto tempo a cache guardada continua a ser usada. */
export const VALIDADE_DA_CACHE = 7 * 24 * 60 * 60 * 1000;

const armazenamento = {
  async getItem(chave: string): Promise<string | null> {
    try {
      const base = await baseLocal();
      const guardado = await base.get('cache', chave);
      return (guardado?.valor as string | undefined) ?? null;
    } catch {
      // Sem IndexedDB (navegação privada, por exemplo) a app continua a
      // funcionar — só perde a cache entre aberturas.
      return null;
    }
  },

  async setItem(chave: string, valor: string): Promise<void> {
    try {
      const base = await baseLocal();
      await base.put('cache', { chave, valor, gravadoEm: Date.now() });
    } catch {
      /* ver acima */
    }
  },

  async removeItem(chave: string): Promise<void> {
    try {
      const base = await baseLocal();
      await base.delete('cache', chave);
    } catch {
      /* ver acima */
    }
  },
};

/**
 * A que servidor pertence esta cache.
 *
 * Quando isto muda, o persister descarta o que estava guardado em vez de o
 * restaurar. Sem isto, trocar de backend deixa a app a mostrar para sempre os
 * dados do anterior: a cache é restaurada no arranque, parece fresca, e com o
 * `refetchOnWindowFocus: false` não se faz um único pedido. Foi exactamente o
 * que aconteceu na passagem para o Supabase — a app mostrava o perfil e as
 * listas do servidor antigo, que já não existia, e não havia nada no ecrã a
 * dizê-lo.
 *
 * Leva a URL do projeto, por isso apontar para outro projeto — ou para um de
 * teste — também limpa. É a pergunta certa: a cache não vale por ser recente,
 * vale por ser do mesmo sítio.
 */
export const DE_ONDE_VEM = `supabase:${import.meta.env.VITE_SUPABASE_URL ?? 'sem-url'}`;

/*
 * O `buster` não é opção do persister — é do `persistOptions`, onde o
 * `PersistQueryClientProvider` o lê. Estava aqui, e aqui não faz nada: o
 * persister destrutura as opções que conhece e ignora o resto, sem erro
 * nenhum. Ou seja, a cache do servidor antigo continuava a ser restaurada.
 */
export const persistenciaLocal = createAsyncStoragePersister({
  storage: armazenamento,
  key: CHAVE,
  throttleTime: 1000,
});
