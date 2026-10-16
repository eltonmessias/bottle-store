import type { ReactNode } from 'react';
import { IconeAlerta } from './Icone';

type Tipo = 'erro' | 'alerta' | 'informacao' | 'sucesso';

/** Mensagem ao utilizador. Os erros são anunciados a leitores de ecrã. */
export function Aviso({ tipo = 'informacao', children }: { tipo?: Tipo; children: ReactNode }) {
  return (
    <p className={`aviso aviso--${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      {(tipo === 'erro' || tipo === 'alerta') && <IconeAlerta className="aviso__icone" />}
      <span>{children}</span>
    </p>
  );
}
