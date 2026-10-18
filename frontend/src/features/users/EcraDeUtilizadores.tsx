import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { Vazio } from '../../components/Vazio';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { IconeMais } from '../../components/Icone';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import { PAPEIS, nomeDoPapel } from '../auth/permissoes';
import type { Papel } from '../../types/dominio';
import { useSessao } from '../auth/useSessao';
import {
  useDevolverAcesso,
  useMudarPapel,
  useRegistarUtilizador,
  useRetirarAcesso,
  useUtilizadores,
} from './useUtilizadores';

/**
 * Quem usa a loja.
 *
 * O Supabase Auth guarda a conta (email e password); aqui decide-se quem tem
 * acesso a esta loja e com que papel.
 */
export function EcraDeUtilizadores() {
  const [aRegistar, setARegistar] = useState(false);
  const { perfil } = useSessao();
  const { data, isPending, error, refetch, isFetching } = useUtilizadores();
  const registar = useRegistarUtilizador();
  const mudarPapel = useMudarPapel();
  const retirar = useRetirarAcesso();
  const devolver = useDevolverAcesso();

  const utilizadores = data?.conteudo ?? [];

  return (
    <section>
      <CabecalhoDePagina
        titulo="Utilizadores"
        subtitulo="Quem entra nesta loja e com que papel."
        acoes={
          <button
            type="button"
            className="botao botao--principal"
            onClick={() => setARegistar(true)}
          >
            <IconeMais className="botao__icone" />
            Dar acesso
          </button>
        }
      />

      <Aviso>
        A conta (email e password) cria-se no Supabase, em Authentication → Users. Aqui dá-se acesso
        a esta loja, com o id que o Supabase mostra para essa conta. Apagar a conta no Supabase
        tira-lhe a forma de entrar, mas não a tira desta lista: é aqui que se retira o acesso, e o
        nome fica, porque é dele que vêm as vendas que a pessoa registou.
      </Aviso>

      {isPending && <Carregando texto="A carregar os utilizadores…" />}
      <AvisoDeErro erro={error} aoTentar={() => void refetch()} aTentar={isFetching} />
      <AvisoDeErro erro={mudarPapel.error} />
      <AvisoDeErro erro={retirar.error} />
      <AvisoDeErro erro={devolver.error} />

      {!isPending && !error && utilizadores.length === 0 && (
        <div className="painel">
          <Vazio
            titulo="Ainda não há ninguém com acesso"
            texto="Crie a conta no Supabase e dê-lhe acesso aqui, com o id que o Supabase mostra."
          />
        </div>
      )}

      {utilizadores.length > 0 && (
        <div className="painel tabela-envolvente">
          <table className="tabela tabela--adaptavel">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Papel</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {utilizadores.map((utilizador) => (
                <tr key={utilizador.id} className={utilizador.ativo ? undefined : 'linha--apagada'}>
                  <th scope="row">
                    {utilizador.nome}
                    {utilizador.id === perfil?.id && <span className="etiqueta"> · é você</span>}
                    {!utilizador.ativo && (
                      <span className="etiqueta etiqueta--alerta">sem acesso</span>
                    )}
                  </th>
                  <td data-etiqueta="Papel">{nomeDoPapel(utilizador.papel)}</td>
                  <td className="tabela__acoes">
                    {/*
                     * Mudar o papel é escolher qual, e não alternar entre dois.
                     * A loja não pode ficar sem dono: isso é o backend que
                     * garante, e a recusa aparece no aviso acima.
                     */}
                    <label className="campo campo--apertado">
                      <span className="so-leitor">Papel de {utilizador.nome}</span>
                      <select
                        value={utilizador.papel}
                        disabled={mudarPapel.isPending || !utilizador.ativo}
                        onChange={(evento) =>
                          mudarPapel.mutate({
                            id: utilizador.id,
                            papel: evento.target.value as Papel,
                          })
                        }
                      >
                        {PAPEIS.map((papel) => (
                          <option key={papel.valor} value={papel.valor}>
                            {papel.nome}
                          </option>
                        ))}
                      </select>
                    </label>

                    {utilizador.ativo ? (
                      <button
                        type="button"
                        className="botao botao--discreto botao--pequeno"
                        disabled={retirar.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Retirar o acesso a ${utilizador.nome}? Deixa de entrar na loja. ` +
                                'As vendas que registou mantêm-se, com o nome dele.',
                            )
                          ) {
                            retirar.mutate(utilizador.id);
                          }
                        }}
                      >
                        Retirar acesso
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="botao botao--pequeno"
                        disabled={devolver.isPending}
                        onClick={() => devolver.mutate(utilizador.id)}
                      >
                        Devolver acesso
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aRegistar && (
        <Modal titulo="Dar acesso à loja" aoFechar={() => setARegistar(false)}>
          <FormularioDeAcesso
            aGravar={registar.isPending}
            erro={registar.error}
            aoCancelar={() => setARegistar(false)}
            aoGravar={(dados) => registar.mutate(dados, { onSuccess: () => setARegistar(false) })}
          />
        </Modal>
      )}
    </section>
  );
}

/** O id vem do Supabase: Authentication → Users → copiar o UID. */
function FormularioDeAcesso({
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  aGravar: boolean;
  erro: unknown;
  aoGravar: (dados: { id: string; nome: string; papel: Papel }) => void;
  aoCancelar: () => void;
}) {
  const [id, setId] = useState('');
  const [nome, setNome] = useState('');
  const [papel, setPapel] = useState<Papel>('caixa');

  const idValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id.trim(),
  );
  const prontoAGravar = idValido && nome.trim() !== '';

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (prontoAGravar) {
          aoGravar({ id: id.trim(), nome: nome.trim(), papel });
        }
      }}
    >
      <label className="campo">
        <span className="campo__etiqueta">Id do utilizador no Supabase</span>
        <input
          value={id}
          autoFocus
          placeholder="00000000-0000-0000-0000-000000000000"
          aria-invalid={id !== '' && !idValido}
          onChange={(evento) => setId(evento.target.value)}
        />
        {id !== '' && !idValido && (
          <span className="campo__erro">
            O id tem de ser o UID que o Supabase mostra (36 caracteres).
          </span>
        )}
      </label>

      <label className="campo">
        <span className="campo__etiqueta">Nome a mostrar</span>
        <input value={nome} maxLength={120} onChange={(evento) => setNome(evento.target.value)} />
      </label>

      <label className="campo">
        <span className="campo__etiqueta">Papel</span>
        <select value={papel} onChange={(evento) => setPapel(evento.target.value as Papel)}>
          {PAPEIS.map((entrada) => (
            <option key={entrada.valor} value={entrada.valor}>
              {entrada.nome}
            </option>
          ))}
        </select>
        <span className="campo__dica">
          {PAPEIS.find((entrada) => entrada.valor === papel)?.explicacao}
        </span>
      </label>

      {erro ? <Aviso tipo="erro">{mensagemDoErro(erro)}</Aviso> : null}

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button
          type="submit"
          className="botao botao--principal"
          disabled={aGravar || !prontoAGravar}
        >
          {aGravar ? 'A guardar…' : 'Dar acesso'}
        </button>
      </div>
    </form>
  );
}
