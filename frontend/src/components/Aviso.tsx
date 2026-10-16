import type { ReactNode } from 'react';

type Tipo = 'erro' | 'alerta' | 'informacao' | 'sucesso';

/** Mensagem ao utilizador. Os erros são anunciados a leitores de ecrã. */
export function Aviso({ tipo = 'informacao', children }: { tipo?: Tipo; children: ReactNode }) {
  return (
    <p className={`aviso aviso--${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}
