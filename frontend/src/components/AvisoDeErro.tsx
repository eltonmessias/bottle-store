import { mensagemDoErro } from '../lib/api';
import { Aviso } from './Aviso';

/**
 * Um erro que se pode recuperar.
 *
 * Um erro sem saída deixa quem está ao balcão num beco: só lhe resta recarregar
 * a página, que é exactamente o que não se faz numa app que trabalha sem rede e
 * tem vendas à espera de seguir.
 */
export function AvisoDeErro({
  erro,
  aoTentar,
  aTentar = false,
}: {
  erro: unknown;
  /** Quando existe, aparece o botão. Normalmente é o `refetch` da consulta. */
  aoTentar?: () => void;
  aTentar?: boolean;
}) {
  if (!erro) {
    return null;
  }

  return (
    <Aviso
      tipo="erro"
      acao={
        aoTentar && (
          <button
            type="button"
            className="botao botao--pequeno"
            disabled={aTentar}
            onClick={aoTentar}
          >
            {aTentar ? 'A tentar…' : 'Tentar outra vez'}
          </button>
        )
      }
    >
      {mensagemDoErro(erro)}
    </Aviso>
  );
}
