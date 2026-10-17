import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { IconeMais, IconeProcurar } from '../../components/Icone';
import { Vazio } from '../../components/Vazio';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { formatarPorNiveis, plural } from '../../lib/niveis';
import type { Produto } from '../../types/dominio';
import { usePode } from '../auth/useSessao';
import { FormularioDeCategoria } from './FormularioDeCategoria';
import { FormularioDeEntrada } from './FormularioDeEntrada';
import { FormularioDeProduto } from './FormularioDeProduto';
import { useCategorias, useCriarCategoria } from './useCategorias';
import {
  novoIdDeMovimento,
  useDesativarProduto,
  useReativarProduto,
  useGravarProduto,
  useRegistarMovimento,
} from './useGravarProduto';
import { useProdutos } from './useProdutos';

type Janela =
  | { tipo: 'fechada' }
  | { tipo: 'novo' }
  | { tipo: 'categoria' }
  | { tipo: 'editar'; produto: Produto }
  | { tipo: 'entrada'; produto: Produto };

/** Catálogo e stock: criar, editar, desativar e dar entrada de mercadoria. */
export function EcraDeProdutos() {
  const [procura, setProcura] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [verDesativados, setVerDesativados] = useState(false);
  const [janela, setJanela] = useState<Janela>({ tipo: 'fechada' });

  const podeGerir = usePode('catalogo');
  const { data, isPending, error } = useProdutos({
    procura,
    categoriaId: categoriaId || null,
    ativos: !verDesativados,
  });
  const { data: categorias } = useCategorias();
  const criarCategoria = useCriarCategoria();
  const gravar = useGravarProduto();
  const desativar = useDesativarProduto();
  const reativar = useReativarProduto();
  const movimento = useRegistarMovimento();

  const produtos = data?.conteudo ?? [];
  const fechar = () => setJanela({ tipo: 'fechada' });

  return (
    <section>
      <CabecalhoDePagina
        titulo="Produtos"
        subtitulo="Catálogo, níveis de venda e entradas de mercadoria."
        acoes={
          podeGerir ? (
            <>
              <button
                type="button"
                className="botao"
                onClick={() => setJanela({ tipo: 'categoria' })}
              >
                Nova categoria
              </button>
              <button
                type="button"
                className="botao botao--principal"
                onClick={() => setJanela({ tipo: 'novo' })}
              >
                <IconeMais className="botao__icone" />
                Novo produto
              </button>
            </>
          ) : undefined
        }
      />

      <div className="filtros">
        <div className="campo campo--com-icone">
          <label className="campo__etiqueta" htmlFor="procurar-produto">
            Procurar
          </label>
          <IconeProcurar className="campo__icone" />
          <input
            id="procurar-produto"
            type="search"
            value={procura}
            placeholder="Nome do produto"
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </div>
        <label className="campo">
          <span className="campo__etiqueta">Categoria</span>
          <select value={categoriaId} onChange={(evento) => setCategoriaId(evento.target.value)}>
            <option value="">Todas</option>
            {(categorias?.conteudo ?? []).map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="caixa-de-visto">
          <input
            type="checkbox"
            checked={verDesativados}
            onChange={(evento) => setVerDesativados(evento.target.checked)}
          />
          Mostrar também os desativados
        </label>
      </div>

      {isPending && <Carregando texto="A carregar os produtos…" />}
      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}
      {desativar.error ? <Aviso tipo="erro">{mensagemDoErro(desativar.error)}</Aviso> : null}
      {reativar.error ? <Aviso tipo="erro">{mensagemDoErro(reativar.error)}</Aviso> : null}

      {!isPending && !error && produtos.length === 0 && (
        <div className="painel">
          <Vazio
            titulo={procura ? 'Nenhum produto encontrado' : 'Ainda não há produtos'}
            texto={
              procura
                ? `Nada corresponde a "${procura}".`
                : 'Crie o primeiro produto com os níveis a que vende: caixa, maço, unidade.'
            }
          />
        </div>
      )}

      <ul className="lista-produtos">
        {produtos.map((produto) => (
          <li key={produto.id} className="cartao produto-item">
            <div className="produto-item__topo">
              <h2 className="produto-item__titulo">
                {produto.nome}
                {!produto.ativo && <span className="etiqueta">desativado</span>}
              </h2>
              <span
                className={produto.abaixoDoMinimo ? 'etiqueta etiqueta--alerta' : 'etiqueta'}
                title={`${formatarQuantidade(produto.stockAtual)} ${plural(produto.unidadeBase, produto.stockAtual)} em stock`}
              >
                {formatarPorNiveis(produto.stockAtual, produto)}
                {produto.abaixoDoMinimo && ' · stock baixo'}
              </span>
            </div>

            {produto.categoriaNome && (
              <p className="produto-item__categoria">{produto.categoriaNome}</p>
            )}

            <ul className="niveis-lista">
              {produto.niveis.map((nivel) => (
                <li key={nivel.id} className="niveis-lista__item">
                  <span className="niveis-lista__nome">{nivel.nome}</span>
                  <span className="niveis-lista__preco">{formatMT(nivel.precoVenda)}</span>
                  <span className="niveis-lista__detalhe">
                    = {formatarQuantidade(nivel.fatorBase)}{' '}
                    {plural(produto.unidadeBase, nivel.fatorBase)} · compra{' '}
                    {formatMT(nivel.precoCompra)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="produto-item__acoes">
              <button
                type="button"
                className="botao botao--pequeno"
                onClick={() => setJanela({ tipo: 'entrada', produto })}
              >
                Entrada de stock
              </button>
              {podeGerir && (
                <>
                  <button
                    type="button"
                    className="botao botao--pequeno"
                    onClick={() => setJanela({ tipo: 'editar', produto })}
                  >
                    Editar
                  </button>
                  {produto.ativo ? (
                    <button
                      type="button"
                      /*
                       * Discreto, e não vermelho: repetido em cada cartão, o
                       * vermelho deixava de querer dizer alguma coisa. O peso
                       * da decisão está na confirmação, que diz o que
                       * acontece ao produto.
                       */
                      className="botao botao--discreto botao--pequeno"
                      disabled={desativar.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Desativar ${produto.nome}? Deixa de aparecer no balcão, mas o histórico mantém-se.`,
                          )
                        ) {
                          desativar.mutate(produto.id);
                        }
                      }}
                    >
                      Desativar
                    </button>
                  ) : (
                    /* Desativar é uma decisão que se muda: a marca volta a
                       entrar, ou desativou-se o produto errado. */
                    <button
                      type="button"
                      className="botao botao--pequeno"
                      disabled={reativar.isPending}
                      onClick={() => reativar.mutate(produto.id)}
                    >
                      Reativar
                    </button>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      {(janela.tipo === 'novo' || janela.tipo === 'editar') && (
        <Modal
          titulo={janela.tipo === 'novo' ? 'Novo produto' : `Editar ${janela.produto.nome}`}
          aoFechar={fechar}
        >
          <FormularioDeProduto
            produto={janela.tipo === 'editar' ? janela.produto : undefined}
            aGravar={gravar.isPending}
            erro={gravar.error}
            aoCancelar={fechar}
            aoGravar={(produto) =>
              gravar.mutate(
                { id: janela.tipo === 'editar' ? janela.produto.id : undefined, produto },
                { onSuccess: fechar },
              )
            }
          />
        </Modal>
      )}

      {janela.tipo === 'categoria' && (
        <Modal titulo="Nova categoria" aoFechar={fechar}>
          <FormularioDeCategoria
            aGravar={criarCategoria.isPending}
            erro={criarCategoria.error}
            aoCancelar={fechar}
            aoGravar={(nome) => criarCategoria.mutate(nome, { onSuccess: fechar })}
          />
        </Modal>
      )}

      {janela.tipo === 'entrada' && (
        <Modal titulo="Entrada de stock" aoFechar={fechar}>
          <FormularioDeEntrada
            produto={janela.produto}
            aGravar={movimento.isPending}
            erro={movimento.error}
            aoCancelar={fechar}
            aoGravar={(dados) =>
              movimento.mutate({ id: novoIdDeMovimento(), ...dados }, { onSuccess: fechar })
            }
          />
        </Modal>
      )}
    </section>
  );
}
