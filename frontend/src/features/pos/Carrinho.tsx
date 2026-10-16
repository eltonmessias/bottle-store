import { Aviso } from '../../components/Aviso';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { totalDaLinha } from './calculos';
import { chaveDaLinha, type Carrinho as EstadoDoCarrinho } from './useCarrinho';

/** As linhas da venda, com a quantidade ajustável. */
export function Carrinho({ carrinho }: { carrinho: EstadoDoCarrinho }) {
  if (carrinho.vazio) {
    return <Aviso>Carrinho vazio. Escolha um produto e um nível para começar a venda.</Aviso>;
  }

  return (
    <div className="carrinho">
      <ul className="carrinho__linhas">
        {carrinho.linhas.map((linha) => {
          const chave = chaveDaLinha(linha.produtoId, linha.nivelId);
          return (
            <li key={chave} className="carrinho__linha">
              <div className="carrinho__descricao">
                <span className="carrinho__produto">{linha.produtoNome}</span>
                <span className="carrinho__nivel">
                  {linha.nivelNome} · {formatMT(linha.precoVenda)} ·{' '}
                  {formatarQuantidade(linha.fatorBase)} {linha.unidadeBase}
                </span>
              </div>

              <div className="carrinho__quantidade">
                <button
                  type="button"
                  className="botao botao--quadrado"
                  aria-label={`Menos um ${linha.nivelNome} de ${linha.produtoNome}`}
                  onClick={() => carrinho.mudarQuantidade(chave, linha.quantidade - 1)}
                >
                  −
                </button>
                <input
                  type="number"
                  className="carrinho__campo"
                  min={0}
                  step={1}
                  value={linha.quantidade}
                  aria-label={`Quantidade de ${linha.nivelNome} de ${linha.produtoNome}`}
                  onChange={(evento) =>
                    carrinho.mudarQuantidade(chave, Number(evento.target.value))
                  }
                />
                <button
                  type="button"
                  className="botao botao--quadrado"
                  aria-label={`Mais um ${linha.nivelNome} de ${linha.produtoNome}`}
                  onClick={() => carrinho.mudarQuantidade(chave, linha.quantidade + 1)}
                >
                  +
                </button>
              </div>

              <span className="carrinho__total">{formatMT(totalDaLinha(linha))}</span>

              <button
                type="button"
                className="botao botao--discreto botao--quadrado"
                aria-label={`Remover ${linha.nivelNome} de ${linha.produtoNome}`}
                onClick={() => carrinho.remover(chave)}
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>

      {carrinho.problemas.length > 0 && (
        <Aviso tipo="erro">
          {carrinho.problemas.map((problema) => (
            <span key={problema.produtoId}>
              Stock insuficiente para {problema.produtoNome}: existem{' '}
              {formatarQuantidade(problema.disponivel)} {problema.unidadeBase} e foram pedidas{' '}
              {formatarQuantidade(problema.pedido)}.
            </span>
          ))}
        </Aviso>
      )}
    </div>
  );
}
