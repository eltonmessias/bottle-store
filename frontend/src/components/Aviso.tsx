import type { ReactNode } from 'react';
import { IconeAlerta } from './Icone';

type Tipo = 'erro' | 'alerta' | 'informacao' | 'sucesso';

/**
 * Mensagem ao utilizador. Os erros são anunciados a leitores de ecrã.
 *
 * Um erro que não se pode recuperar deixa a pessoa num beco: só lhe resta
 * recarregar a página, que é exactamente o que não se faz numa app que
 * trabalha sem rede. Por isso quem mostra um erro deve dar-lhe uma `acao`.
 */
export function Aviso({
  tipo = 'informacao',
  children,
  acao,
}: {
  tipo?: Tipo;
  children: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <p className={`aviso aviso--${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      {(tipo === 'erro' || tipo === 'alerta') && <IconeAlerta className="aviso__icone" />}
      <span>{children}</span>
      {acao && <span className="aviso__acao">{acao}</span>}
    </p>
  );
}
