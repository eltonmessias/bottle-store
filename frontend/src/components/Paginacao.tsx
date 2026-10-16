/**
 * Rodapé de uma tabela com muitas linhas.
 *
 * Diz sempre quantas linhas há ao todo: numa lista de vendas, saber que são
 * 4 ou 400 muda o que a pessoa faz a seguir.
 */
export function Paginacao({
  pagina,
  tamanho,
  total,
  aoMudarPagina,
}: {
  /** Começa em zero, como na API. */
  pagina: number;
  tamanho: number;
  total: number;
  aoMudarPagina: (pagina: number) => void;
}) {
  if (total === 0) {
    return null;
  }

  const primeira = pagina * tamanho + 1;
  const ultima = Math.min(total, (pagina + 1) * tamanho);
  const totalDePaginas = Math.max(1, Math.ceil(total / tamanho));

  return (
    <div className="paginacao">
      <span className="paginacao__contagem">
        {primeira}–{ultima} de {total}
      </span>

      <div className="paginacao__botoes">
        <button
          type="button"
          className="botao botao--pequeno"
          disabled={pagina === 0}
          onClick={() => aoMudarPagina(pagina - 1)}
        >
          Anterior
        </button>
        <span className="paginacao__pagina">
          {pagina + 1} de {totalDePaginas}
        </span>
        <button
          type="button"
          className="botao botao--pequeno"
          disabled={pagina + 1 >= totalDePaginas}
          onClick={() => aoMudarPagina(pagina + 1)}
        >
          Seguinte
        </button>
      </div>
    </div>
  );
}
