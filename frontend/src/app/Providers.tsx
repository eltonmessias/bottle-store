import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useState, type ReactNode } from 'react';
import { SessaoProvider } from '../features/auth/SessaoProvider';
import { ErroDaApiError } from '../lib/api';
import { DE_ONDE_VEM, persistenciaLocal, VALIDADE_DA_CACHE } from '../sync/persistencia';
import { SincronizacaoProvider } from '../sync/SincronizacaoProvider';

/**
 * Providers da aplicação: cache do servidor (TanStack Query, guardada na base
 * local), sessão e fila de sincronização.
 *
 * O estado do servidor vive todo na cache do Query — não se copia para estado
 * global à mão — e essa cache é gravada em IndexedDB, por isso a app abre com
 * dados mesmo sem ligação.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Tem de sobreviver ao fecho da app para a cache guardada servir
            // de alguma coisa.
            gcTime: VALIDADE_DA_CACHE,
            retry: (tentativas, erro) => {
              // Não vale a pena repetir o que o servidor já recusou.
              if (erro instanceof ErroDaApiError) {
                return false;
              }
              return tentativas < 2;
            },
            refetchOnWindowFocus: false,
            // Sem ligação, fica-se com o que está em cache em vez de falhar.
            networkMode: 'offlineFirst',
          },
          mutations: {
            retry: false,
            networkMode: 'offlineFirst',
          },
        },
      }),
  );

  return (
    <PersistQueryClientProvider
      client={cache}
      persistOptions={{
        persister: persistenciaLocal,
        maxAge: VALIDADE_DA_CACHE,
        // A cache só se restaura se for do mesmo servidor. Ver persistencia.ts.
        buster: DE_ONDE_VEM,
      }}
    >
      <SincronizacaoProvider>
        <SessaoProvider>{children}</SessaoProvider>
      </SincronizacaoProvider>
    </PersistQueryClientProvider>
  );
}
