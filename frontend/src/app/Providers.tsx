import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ErroDaApiError } from '../lib/api';
import { SessaoProvider } from '../features/auth/SessaoProvider';

/**
 * Providers da aplicação: cache do servidor (TanStack Query) e sessão.
 *
 * O estado do servidor vive todo na cache do Query — não se copia para estado
 * global à mão.
 */
export function Providers({ children }: { children: ReactNode }) {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Ao balcão a ligação cai: vale mais mostrar o que está em cache do
            // que um ecrã vazio.
            staleTime: 30_000,
            gcTime: 24 * 60 * 60 * 1000,
            retry: (tentativas, erro) => {
              // Não vale a pena repetir o que o servidor já recusou.
              if (erro instanceof ErroDaApiError) {
                return false;
              }
              return tentativas < 2;
            },
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={cache}>
      <SessaoProvider>{children}</SessaoProvider>
    </QueryClientProvider>
  );
}
