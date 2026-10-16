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

export const persistenciaLocal = createAsyncStoragePersister({
  storage: armazenamento,
  key: CHAVE,
  throttleTime: 1000,
});
