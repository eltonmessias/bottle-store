import { useId, useState } from 'react';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { IconeMais, IconeProcurar } from '../../components/Icone';
import { Modal } from '../../components/Modal';
import { Vazio } from '../../components/Vazio';
import { formatarData } from '../../lib/datas';
import type { Cliente } from '../../types/dominio';
import {
  useClientes,
  useDesativarCliente,
  useGravarCliente,
  useReativarCliente,
} from './useClientes';
import { FormularioDeCliente } from './FormularioDeCliente';

type Janela = { tipo: 'fechada' } | { tipo: 'novo' } | { tipo: 'editar'; cliente: Cliente };

/**
 * Quem compra na loja.
 *
 * Por si só serve para saber a quem se vendeu — e é a base do fiado, que
 * precisa de uma dívida por cliente.
 */
export function EcraDeClientes() {
  const campoProcura = useId();
  const [procura, setProcura] = useState('');
  const [verDesativados, setVerDesativados] = useState(false);
  const [janela, setJanela] = useState<Janela>({ tipo: 'fechada' });

  const { data, isPending, error, refetch, isFetching } = useClientes({
    procura,
    ativos: !verDesativados,
  });
  const gravar = useGravarCliente();
  const desativar = useDesativarCliente();
  const reativar = useReativarCliente();

  const clientes = data?.conteudo ?? [];
  const fechar = () => setJanela({ tipo: 'fechada' });

  return (
    <section>
      <CabecalhoDePagina
        titulo="Clientes"
        subtitulo="Quem compra na loja, e como se lhe chega."
        acoes={
          <button
            type="button"
            className="botao botao--principal"
            onClick={() => setJanela({ tipo: 'novo' })}
          >
            <IconeMais className="botao__icone" />
            Novo cliente
          </button>
        }
      />

      <div className="filtros">
        <div className="campo campo--com-icone">
          <label className="campo__etiqueta" htmlFor={campoProcura}>
            Procurar
          </label>
          <IconeProcurar className="campo__icone" />
          <input
            id={campoProcura}
            type="search"
            value={procura}
            placeholder="Nome ou telefone"
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </div>

        <label className="caixa-de-visto">
          <input
            type="checkbox"
            checked={verDesativados}
            onChange={(evento) => setVerDesativados(evento.target.checked)}
          />
          Mostrar também os desativados
        </label>
      </div>

      <AvisoDeErro erro={error} aoTentar={() => void refetch()} aTentar={isFetching} />
      <AvisoDeErro erro={desativar.error} />
      <AvisoDeErro erro={reativar.error} />

      {isPending && <Carregando texto="A carregar os clientes…" />}

      {!isPending && !error && clientes.length === 0 && (
        <div className="painel">
          <Vazio
            titulo={procura ? 'Nenhum cliente encontrado' : 'Ainda não há clientes'}
            texto={
              procura
                ? `Nada corresponde a "${procura}". Tente outro nome ou telefone.`
                : 'Registe quem compra com frequência: é por aqui que a venda ganha dono.'
            }
            acao={
              !procura && (
                <button
                  type="button"
                  className="botao botao--principal"
                  onClick={() => setJanela({ tipo: 'novo' })}
                >
                  Novo cliente
                </button>
              )
            }
          />
        </div>
      )}

      {clientes.length > 0 && (
        <div className="painel tabela-envolvente">
          <table className="tabela tabela--adaptavel">
            <caption className="so-leitor">Clientes da loja</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Telefone</th>
                <th scope="col">Nota</th>
                <th scope="col">Cliente desde</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {clientes.map((cliente) => (
                <tr key={cliente.id} className={cliente.ativo ? undefined : 'linha--apagada'}>
                  <th scope="row">
                    {cliente.nome}
                    {!cliente.ativo && <span className="etiqueta">desativado</span>}
                  </th>
                  <td data-etiqueta="Telefone">{cliente.telefone ?? '—'}</td>
                  <td data-etiqueta="Nota">{cliente.nota ?? '—'}</td>
                  <td data-etiqueta="Cliente desde">{formatarData(cliente.criadoEm)}</td>
                  <td className="tabela__acoes">
                    <button
                      type="button"
                      className="botao botao--pequeno"
                      onClick={() => setJanela({ tipo: 'editar', cliente })}
                    >
                      Editar
                    </button>
                    {cliente.ativo ? (
                      <button
                        type="button"
                        className="botao botao--discreto botao--pequeno"
                        disabled={desativar.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Desativar ${cliente.nome}? Deixa de aparecer na lista, mas as vendas dele mantêm-se.`,
                            )
                          ) {
                            desativar.mutate(cliente.id);
                          }
                        }}
                      >
                        Desativar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="botao botao--pequeno"
                        disabled={reativar.isPending}
                        onClick={() => reativar.mutate(cliente.id)}
                      >
                        Reativar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {janela.tipo !== 'fechada' && (
        <Modal
          titulo={janela.tipo === 'novo' ? 'Novo cliente' : `Editar ${janela.cliente.nome}`}
          aoFechar={fechar}
        >
          <FormularioDeCliente
            cliente={janela.tipo === 'editar' ? janela.cliente : undefined}
            aGravar={gravar.isPending}
            erro={gravar.error}
            aoCancelar={fechar}
            aoGravar={(dados) =>
              gravar.mutate(
                { ...dados, id: janela.tipo === 'editar' ? janela.cliente.id : undefined },
                { onSuccess: fechar },
              )
            }
          />
        </Modal>
      )}
    </section>
  );
}
