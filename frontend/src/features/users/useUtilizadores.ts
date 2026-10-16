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
 * Dá acesso a alguém que já existe no Supabase Auth.
 *
 * O id é o do utilizador no Supabase (Authentication → Users). É assim que se
 * dá acesso sem o backend precisar da chave de serviço do Supabase.
 */
export function useRegistarUtilizador() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (perfil: { id: string; nome: string; papel: Papel }) =>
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
