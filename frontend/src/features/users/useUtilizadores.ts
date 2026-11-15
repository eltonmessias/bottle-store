import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { Pagina, Papel, Perfil } from '../../types/dominio';

const CHAVE = ['utilizadores'] as const;

/** Quem tem acesso à loja. Só o dono vê esta lista. */
export function useUtilizadores() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: () => pedir<Pagina<Perfil>>('/profiles', { parametros: { size: 100 } }),
  });
}

/**
 * Dá entrada na loja a alguém.
 *
 * O dono escolhe o email, uma password inicial e o papel — já não há nada a
 * copiar de outra consola. A password é para quem a recebe mudar depois.
 */
export function useRegistarUtilizador() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (perfil: { email: string; password: string; nome: string; papel: Papel }) =>
      pedir<Perfil>('/profiles', { metodo: 'POST', corpo: perfil }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

/** Muda o papel. O backend recusa deixar a loja sem nenhum dono. */
export function useMudarPapel() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: ({ id, papel }: { id: string; papel: Papel }) =>
      pedir<Perfil>(`/profiles/${id}/papel`, { metodo: 'PUT', parametros: { papel } }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

/**
 * Retira a entrada na loja.
 *
 * O perfil não se apaga: é dele que vem o nome de quem registou cada venda.
 * O backend recusa deixar a loja sem nenhum dono que entre.
 */
export function useRetirarAcesso() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => pedir<Perfil>(`/profiles/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

/** Devolve a entrada a quem a tinha perdido. */
export function useDevolverAcesso() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => pedir<Perfil>(`/profiles/${id}/reactivate`, { metodo: 'POST' }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
    },
  });
}

/**
 * Repõe a password de alguém da equipa.
 *
 * O ecrã já dizia que isto se fazia aqui, e não havia por onde: o caminho e a
 * Edge Function existiam, mas ninguém lhes chamava. Quem se esquecesse da
 * password ficava de fora até alguém ir ao painel do Supabase.
 *
 * Não mexe na lista — o que muda é a password, e essa não se mostra.
 */
export function useReporPassword() {
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      pedir<{ ok: boolean }>(`/profiles/${id}/password`, { metodo: 'PUT', corpo: { password } }),
  });
}
