import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { mensagemDoErro } from '../../lib/api';
import { formatarDataHora } from '../../lib/datas';
import { formatarQuantidade } from '../../lib/moeda';
import type { TipoMovimento } from '../../types/dominio';
import { useMovimentos } from './useStock';

const NOMES: Record<TipoMovimento, string> = {
  // O stock inicial é um movimento como os outros — é a primeira linha do
  // ledger de um produto, e sem nome aparecia em branco.
  abertura: 'Stock inicial',
  entrada: 'Entrada',
  venda: 'Venda',
  devolucao: 'Devolução',
  ajuste: 'Ajuste',
};

/**
 * O ledger de um produto, do mais recente para o mais antigo.
 *
 * É daqui que sai o stock: a soma destas linhas mais o stock inicial. Mostrar
 * o ledger é a forma de explicar um stock que pareça errado.
 */
export function HistoricoDeMovimentos({
  produtoId,
  unidadeBase,
}: {
  produtoId: string;
  unidadeBase: string;
}) {
  const { data, isPending, error } = useMovimentos(produtoId);

  if (isPending) {
    return <Carregando texto="A carregar os movimentos…" />;
  }
  if (error) {
    return <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>;
  }

  const movimentos = data?.conteudo ?? [];
  if (movimentos.length === 0) {
    return <Aviso>Ainda não há movimentos para este produto.</Aviso>;
  }

  return (
    <table className="tabela tabela--adaptavel">
      <caption className="tabela__legenda">
        Quantidades em {unidadeBase}; positivo entra, negativo sai
      </caption>
      <thead>
        <tr>
          <th scope="col">Quando</th>
          <th scope="col">Tipo</th>
          <th scope="col">Quantidade</th>
          <th scope="col">Nota</th>
        </tr>
      </thead>
      <tbody>
        {movimentos.map((movimento) => (
          <tr key={movimento.id}>
            <th scope="row">{formatarDataHora(movimento.criadoEm)}</th>
            <td data-etiqueta="Tipo">{NOMES[movimento.tipo]}</td>
            <td
              className={movimento.qtdBase < 0 ? 'quantidade--saida' : 'quantidade--entrada'}
              data-etiqueta="Quantidade"
            >
              {movimento.qtdBase > 0 ? '+' : '−'}
              {formatarQuantidade(Math.abs(movimento.qtdBase))}
            </td>
            <td data-etiqueta="Nota">{movimento.nota ?? ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
