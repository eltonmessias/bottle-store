import { useId } from 'react';
import { Aviso } from '../../components/Aviso';
import { EsqueletoDeCartoesDeProduto } from '../../components/Esqueleto';
import { IconeProcurar } from '../../components/Icone';
import { Vazio } from '../../components/Vazio';
import { mensagemDoErro } from '../../lib/api';
import { formatarPorNiveis, plural } from '../../lib/niveis';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import type { NivelDeVenda, Produto } from '../../types/dominio';
import { useProdutos } from '../products/useProdutos';

/**
 * Procurar produto e escolher o nível.
 *
 * Cada nível é um botão com o preço à vista: um toque põe uma unidade desse
 * nível no carrinho. É o caminho mais curto entre ver o produto e tê-lo na
 * venda.
 */
export function ProcuraDeProdutos({
  procura,
  aoMudarProcura,
  aoEscolher,
  espacoPara,
}: {
  procura: string;
  aoMudarProcura: (texto: string) => void;
  aoEscolher: (produto: Produto, nivel: NivelDeVenda) => void;
  /**
   * Quantos deste nível ainda cabem, contando o que já está no carrinho.
   * `null` quer dizer que não se sabe, e aí não se trava.
   */
  espacoPara?: (produto: Produto, nivel: NivelDeVenda) => number | null;
}) {
  const campo = useId();
  /*
   * 200, e não os 50 por omissão.
   *
   * A lista vem ordenada por nome, e com o tamanho por omissão o balcão
   * mostrava os primeiros 50 produtos e mais nada — os do fim do alfabeto
   * desapareciam da grelha e só se encontravam escrevendo o nome. É o mesmo
   * número que o ecrã já usa para o mapa de stock, para os dois falarem do
   * mesmo catálogo.
   */
  const { data, isPending, error, refetch, isFetching } = useProdutos({ procura, tamanho: 200 });
  const produtos = data?.conteudo ?? [];
  const deFora = Math.max((data?.total ?? 0) - produtos.length, 0);

  return (
    <section className="balcao__catalogo">
      <div className="campo campo--com-icone">
        <label className="campo__etiqueta" htmlFor={campo}>
          Procurar produto
        </label>
        <IconeProcurar className="campo__icone" />
        <input
          id={campo}
          type="search"
          value={procura}
          autoFocus
          placeholder="Nome do produto"
          onChange={(evento) => aoMudarProcura(evento.target.value)}
        />
      </div>

      {isPending && <EsqueletoDeCartoesDeProduto texto="A carregar os produtos…" />}

      {error && (
        <Aviso
          tipo="erro"
          acao={
            <button
              type="button"
              className="botao botao--pequeno"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              {isFetching ? 'A tentar…' : 'Tentar outra vez'}
            </button>
          }
        >
          {mensagemDoErro(error)}
        </Aviso>
      )}

      {!isPending && !error && produtos.length === 0 && (
        <div className="painel">
          <Vazio
            titulo={procura ? 'Nenhum produto encontrado' : 'Ainda não há produtos'}
            texto={
              procura
                ? `Nada corresponde a "${procura}". Tente outro nome.`
                : 'Crie os produtos em Produtos, com os níveis e os preços a que vende.'
            }
          />
        </div>
      )}

      <ul className="produtos-grelha">
        {produtos.map((produto) => (
          <li key={produto.id} className="produto-cartao">
            <div className="produto-cartao__topo">
              <div>
                <h2 className="produto-cartao__nome">{produto.nome}</h2>
                {produto.categoriaNome && (
                  <span className="produto-cartao__categoria">{produto.categoriaNome}</span>
                )}
              </div>
              <span
                className={produto.abaixoDoMinimo ? 'etiqueta etiqueta--alerta' : 'etiqueta'}
                title={`${formatarQuantidade(produto.stockAtual)} ${plural(produto.unidadeBase, produto.stockAtual)} em stock`}
              >
                {formatarPorNiveis(produto.stockAtual, produto)}
              </span>
            </div>

            <div className="niveis-botoes">
              {produto.niveis.map((nivel) => {
                /*
                 * O espaço conta o carrinho; o stock do catálogo, sozinho, não
                 * conta. Ficaram 3 embalagens e já estão as 3 no carrinho: o
                 * botão tem de parar, senão sai mercadoria que não existe.
                 */
                const espaco = espacoPara?.(produto, nivel) ?? null;
                const semStock =
                  espaco === null ? produto.stockAtual < nivel.fatorBase : espaco <= 0;
                return (
                  <button
                    key={nivel.id}
                    type="button"
                    className="nivel-botao"
                    onClick={() => aoEscolher(produto, nivel)}
                    disabled={semStock}
                    title={semStock ? `Não há mais stock para 1 ${nivel.nome}` : undefined}
                  >
                    <span className="nivel-botao__nome">
                      {nivel.nome}
                      <span className="nivel-botao__equivalencia">
                        {formatarQuantidade(nivel.fatorBase)}{' '}
                        {plural(produto.unidadeBase, nivel.fatorBase)}
                      </span>
                    </span>
                    {/* Com o dedo não há `title` nenhum: se não dá, diz-se. */}
                    <span className="nivel-botao__preco">
                      {semStock ? 'Sem stock' : formatMT(nivel.precoVenda)}
                    </span>
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      {/*
       * Um corte silencioso é pior do que um corte anunciado: sem isto, um
       * produto que não aparece parece um produto que não existe.
       */}
      {deFora > 0 && (
        <p className="catalogo__corte">
          Há mais {deFora} {deFora === 1 ? 'produto' : 'produtos'} que não cabem aqui. Escreva o
          nome para o encontrar.
        </p>
      )}
    </section>
  );
}
