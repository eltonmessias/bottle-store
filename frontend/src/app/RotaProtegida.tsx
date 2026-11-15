import type { ReactNode } from 'react';
import { Carregando } from '../components/Carregando';
import { EcraDeLogin } from '../features/auth/EcraDeLogin';
import { PortaDoCaixa } from '../features/cash/PortaDoCaixa';
import { nomeDoPapel, pode, type Permissao } from '../features/auth/permissoes';
import { useSessao } from '../features/auth/useSessao';

/**
 * Deixa passar quem tem sessão e perfil na loja.
 *
 * Com `permissao`, esconde o ecrã de quem não a tem — mas a decisão final é
 * sempre do backend; isto só evita mostrar o que ia ser recusado.
 */
export function RotaProtegida({
  permissao,
  children,
}: {
  permissao?: Permissao;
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

  if (permissao && !pode(perfil.papel, permissao)) {
    return (
      <main className="conteudo">
        <div className="cartao">
          <h1>Sem acesso</h1>
          <p>
            Esta área não é do seu papel na loja. Entrou como{' '}
            <strong>{nomeDoPapel(perfil.papel)}</strong>; peça ao dono se precisar de lá chegar.
          </p>
        </div>
      </main>
    );
  }

  // A porta fica aqui, e nao no balcao: um caixa que escreva /vendas no
  // endereco bate na mesma porta.
  return <PortaDoCaixa>{children}</PortaDoCaixa>;
}
