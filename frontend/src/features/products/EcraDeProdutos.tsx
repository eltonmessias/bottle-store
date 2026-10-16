import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import type { Produto } from '../../types/dominio';
import { useEDono } from '../auth/useSessao';
import { FormularioDeCategoria } from './FormularioDeCategoria';
import { FormularioDeEntrada } from './FormularioDeEntrada';
import { FormularioDeProduto } from './FormularioDeProduto';
import { useCategorias, useCriarCategoria } from './useCategorias';
import {
  novoIdDeMovimento,
  useDesativarProduto,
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

  const eDono = useEDono();
  const { data, isPending, error } = useProdutos({
    procura,
    categoriaId: categoriaId || null,
    ativos: !verDesativados,
  });
  const { data: categorias } = useCategorias();
  const criarCategoria = useCriarCategoria();
  const gravar = useGravarProduto();
  const desativar = useDesativarProduto();
  const movimento = useRegistarMovimento();

  const produtos = data?.conteudo ?? [];
  const fechar = () => setJanela({ tipo: 'fechada' });

  return (
    <section className="produtos">
      <div className="produtos__cabecalho">
        <h1>Produtos</h1>
        {eDono && (
          <div className="atalhos">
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
              Novo produto
            </button>
          </div>
        )}
      </div>

      <div className="produtos__filtros">
        <label className="campo">
          <span className="campo__etiqueta">Procurar</span>
          <input
            type="search"
            value={procura}
            placeholder="Nome do produto"
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </label>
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

      {!isPending && !error && produtos.length === 0 && (
        <Aviso>
          {procura ? `Nenhum produto encontrado para "${procura}".` : 'Ainda não há produtos.'}
        </Aviso>
      )}

      <ul className="lista">
        {produtos.map((produto) => (
          <li key={produto.id} className="cartao">
            <div className="lista__cabecalho">
              <h2 className="lista__titulo">
                {produto.nome}
                {!produto.ativo && <span className="etiqueta"> · desativado</span>}
              </h2>
              <span className={produto.abaixoDoMinimo ? 'etiqueta etiqueta--alerta' : 'etiqueta'}>
                {formatarQuantidade(produto.stockAtual)} {produto.unidadeBase}
                {produto.abaixoDoMinimo && ' · stock baixo'}
              </span>
            </div>

            {produto.categoriaNome && <p className="etiqueta">{produto.categoriaNome}</p>}

            <ul className="niveis">
              {produto.niveis.map((nivel) => (
                <li key={nivel.id} className="niveis__item">
                  <span className="niveis__nome">{nivel.nome}</span>
                  <span className="niveis__preco">{formatMT(nivel.precoVenda)}</span>
                  <span className="niveis__fator">
                    compra {formatMT(nivel.precoCompra)} · = {formatarQuantidade(nivel.fatorBase)}{' '}
                    {produto.unidadeBase}
                  </span>
                </li>
              ))}
            </ul>

            <div className="lista__acoes">
              <button
                type="button"
                className="botao"
                onClick={() => setJanela({ tipo: 'entrada', produto })}
              >
                Entrada de stock
              </button>
              {eDono && (
                <>
                  <button
                    type="button"
                    className="botao"
                    onClick={() => setJanela({ tipo: 'editar', produto })}
                  >
                    Editar
                  </button>
                  {produto.ativo && (
                    <button
                      type="button"
                      className="botao botao--discreto"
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
