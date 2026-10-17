import { Aviso } from '../../components/Aviso';
import { IconeFechar, IconeMais, IconeMenos } from '../../components/Icone';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { plural } from '../../lib/niveis';
import { totalDaLinha } from './calculos';
import { chaveDaLinha, type Carrinho as EstadoDoCarrinho } from './useCarrinho';

/** As linhas da venda, com a quantidade ajustável. */
export function Carrinho({ carrinho }: { carrinho: EstadoDoCarrinho }) {
  if (carrinho.vazio) {
    return (
      <p className="formulario__nota">
        Carrinho vazio. Escolha um produto e um nível para começar a venda.
      </p>
    );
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
                  {formatarQuantidade(linha.fatorBase)} {plural(linha.unidadeBase, linha.fatorBase)}
                </span>
              </div>

              <div className="carrinho__quantidade">
                <button
                  type="button"
                  className="botao botao--quadrado botao--pequeno"
                  aria-label={`Menos um ${linha.nivelNome} de ${linha.produtoNome}`}
                  onClick={() => carrinho.mudarQuantidade(chave, linha.quantidade - 1)}
                >
                  <IconeMenos className="botao__icone" />
                </button>
                <input
                  type="number"
                  className="carrinho__campo"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={linha.quantidade}
                  aria-label={`Quantidade de ${linha.nivelNome} de ${linha.produtoNome}`}
                  onChange={(evento) =>
                    carrinho.mudarQuantidade(chave, Number(evento.target.value))
                  }
                />
                <button
                  type="button"
                  className="botao botao--quadrado botao--pequeno"
                  aria-label={`Mais um ${linha.nivelNome} de ${linha.produtoNome}`}
                  onClick={() => carrinho.mudarQuantidade(chave, linha.quantidade + 1)}
                >
                  <IconeMais className="botao__icone" />
                </button>
              </div>

              <span className="carrinho__total">{formatMT(totalDaLinha(linha))}</span>

              <button
                type="button"
                className="botao botao--discreto botao--quadrado botao--pequeno"
                aria-label={`Remover ${linha.nivelNome} de ${linha.produtoNome}`}
                onClick={() => carrinho.remover(chave)}
              >
                <IconeFechar className="botao__icone" />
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
