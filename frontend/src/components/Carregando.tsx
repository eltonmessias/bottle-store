/** Estado de espera, com texto para quem usa leitor de ecrã. */
export function Carregando({ texto = 'A carregar…' }: { texto?: string }) {
  return (
    <div className="carregando" role="status" aria-live="polite">
      <span className="carregando__roda" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}
