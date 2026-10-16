import { createContext } from 'react';
import type { Perfil } from '../../types/dominio';

export interface Sessao {
  /** Verdadeiro enquanto ainda não se sabe se há sessão. */
  aCarregar: boolean;
  /** Token válido no dispositivo. */
  autenticado: boolean;
  /** Perfil vindo de /api/me; nulo se a conta ainda não tem acesso à loja. */
  perfil: Perfil | null;
  /** Mensagem a mostrar quando a conta não tem acesso. */
  erroDeAcesso: string | null;
  entrar: (email: string, password: string) => Promise<void>;
  sair: () => Promise<void>;
}

export const ContextoDeSessao = createContext<Sessao | null>(null);
