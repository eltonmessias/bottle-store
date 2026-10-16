import { useId } from 'react';
import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import type { NivelDeVenda, Produto } from '../../types/dominio';
import { useProdutos } from '../products/useProdutos';

/**
 * Procurar produto e escolher o nível.
 *
 * Cada nível é um botão: um toque põe uma unidade desse nível no carrinho. É o
 * caminho mais curto entre ver o produto e tê-lo na venda.
 */
export function ProcuraDeProdutos({
  procura,
  aoMudarProcura,
  aoEscolher,
}: {
  procura: string;
  aoMudarProcura: (texto: string) => void;
  aoEscolher: (produto: Produto, nivel: NivelDeVenda) => void;
}) {
  const campo = useId();
  const { data, isPending, error } = useProdutos({ procura });
  const produtos = data?.conteudo ?? [];

  return (
    <section className="balcao__procura">
      <label className="campo" htmlFor={campo}>
        <span className="campo__etiqueta">Procurar produto</span>
        <input
          id={campo}
          type="search"
          value={procura}
          autoFocus
          placeholder="Nome do produto"
          onChange={(evento) => aoMudarProcura(evento.target.value)}
        />
      </label>

      {isPending && <Carregando texto="A carregar os produtos…" />}
      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}

      {!isPending && !error && produtos.length === 0 && (
        <Aviso>
          {procura
            ? `Nenhum produto encontrado para "${procura}".`
            : 'Ainda não há produtos no catálogo.'}
        </Aviso>
      )}

      <ul className="resultados">
        {produtos.map((produto) => (
          <li key={produto.id} className="cartao resultados__item">
            <div className="lista__cabecalho">
              <h2 className="lista__titulo">{produto.nome}</h2>
              <span className={produto.abaixoDoMinimo ? 'etiqueta etiqueta--alerta' : 'etiqueta'}>
                {formatarQuantidade(produto.stockAtual)} {produto.unidadeBase}
              </span>
            </div>

            <div className="niveis-botoes">
              {produto.niveis.map((nivel) => (
                <button
                  key={nivel.id}
                  type="button"
                  className="botao nivel-botao"
                  onClick={() => aoEscolher(produto, nivel)}
                  disabled={produto.stockAtual < nivel.fatorBase}
                  title={
                    produto.stockAtual < nivel.fatorBase
                      ? `Não há stock para 1 ${nivel.nome.toLowerCase()}`
                      : undefined
                  }
                >
                  <span className="nivel-botao__nome">{nivel.nome}</span>
                  <span className="nivel-botao__preco">{formatMT(nivel.precoVenda)}</span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
