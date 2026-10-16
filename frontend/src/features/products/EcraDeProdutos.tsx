import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { useProdutos } from './useProdutos';

/**
 * Catálogo, por agora só de leitura.
 *
 * A gestão (criar, editar, entradas de stock) chega na Fase 8; este ecrã já
 * mostra os produtos, os níveis e o stock vindos da API.
 */
export function EcraDeProdutos() {
  const { data, isPending, error } = useProdutos();

  if (isPending) {
    return <Carregando texto="A carregar os produtos…" />;
  }
  if (error) {
    return <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>;
  }

  const produtos = data?.conteudo ?? [];

  return (
    <section>
      <h1>Produtos</h1>

      {produtos.length === 0 ? (
        <Aviso>Ainda não há produtos. A criação de produtos chega na Fase 8.</Aviso>
      ) : (
        <ul className="lista">
          {produtos.map((produto) => (
            <li key={produto.id} className="cartao">
              <div className="lista__cabecalho">
                <h2 className="lista__titulo">{produto.nome}</h2>
                <span className={produto.abaixoDoMinimo ? 'etiqueta etiqueta--alerta' : 'etiqueta'}>
                  {formatarQuantidade(produto.stockAtual)} {produto.unidadeBase}
                  {produto.abaixoDoMinimo ? ' · stock baixo' : ''}
                </span>
              </div>

              <ul className="niveis">
                {produto.niveis.map((nivel) => (
                  <li key={nivel.id} className="niveis__item">
                    <span className="niveis__nome">{nivel.nome}</span>
                    <span className="niveis__preco">{formatMT(nivel.precoVenda)}</span>
                    <span className="niveis__fator">
                      = {formatarQuantidade(nivel.fatorBase)} {produto.unidadeBase}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
