import type { ReactNode } from 'react';
import { Carregando } from '../components/Carregando';
import { EcraDeLogin } from '../features/auth/EcraDeLogin';
import { useSessao } from '../features/auth/useSessao';

/**
 * Deixa passar quem tem sessão e perfil na loja.
 *
 * Com `apenasDono`, esconde o ecrã de quem não é dono — mas a decisão final é
 * sempre do backend; isto só evita mostrar o que ia ser recusado.
 */
export function RotaProtegida({
  apenasDono = false,
  children,
}: {
  apenasDono?: boolean;
  children: ReactNode;
}) {
  const { aCarregar, autenticado, perfil } = useSessao();

  if (aCarregar) {
    return <Carregando texto="A verificar a sessão…" />;
  }

  // Sem sessão, ou autenticado mas sem acesso à loja: o login explica porquê.
  if (!autenticado || !perfil) {
    return <EcraDeLogin />;
  }

  if (apenasDono && !perfil.dono) {
    return (
      <main className="conteudo">
        <div className="cartao">
          <h1>Sem acesso</h1>
          <p>Esta área é só do dono da loja.</p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
