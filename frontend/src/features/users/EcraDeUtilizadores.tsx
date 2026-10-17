import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { IconeMais } from '../../components/Icone';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import type { Papel } from '../../types/dominio';
import { useSessao } from '../auth/useSessao';
import { useMudarPapel, useRegistarUtilizador, useUtilizadores } from './useUtilizadores';

/**
 * Quem usa a loja.
 *
 * O Supabase Auth guarda a conta (email e password); aqui decide-se quem tem
 * acesso a esta loja e com que papel.
 */
export function EcraDeUtilizadores() {
  const [aRegistar, setARegistar] = useState(false);
  const { perfil } = useSessao();
  const { data, isPending, error } = useUtilizadores();
  const registar = useRegistarUtilizador();
  const mudarPapel = useMudarPapel();

  const utilizadores = data?.conteudo ?? [];

  return (
    <section className="produtos">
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
        a esta loja, com o id que o Supabase mostra para essa conta.
      </Aviso>

      {isPending && <Carregando texto="A carregar os utilizadores…" />}
      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}
      {mudarPapel.error ? <Aviso tipo="erro">{mensagemDoErro(mudarPapel.error)}</Aviso> : null}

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
                <tr key={utilizador.id}>
                  <th scope="row">
                    {utilizador.nome}
                    {utilizador.id === perfil?.id && <span className="etiqueta"> · é você</span>}
                  </th>
                  <td data-etiqueta="Papel">{utilizador.dono ? 'Dono' : 'Funcionário'}</td>
                  <td className="tabela__acoes">
                    <button
                      type="button"
                      className="botao botao--pequeno"
                      disabled={mudarPapel.isPending}
                      onClick={() =>
                        mudarPapel.mutate({
                          id: utilizador.id,
                          papel: utilizador.dono ? 'funcionario' : 'dono',
                        })
                      }
                    >
                      {utilizador.dono ? 'Passar a funcionário' : 'Passar a dono'}
                    </button>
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
  const [papel, setPapel] = useState<Papel>('funcionario');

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
          <option value="funcionario">Funcionário — vende e dá entrada de stock</option>
          <option value="dono">Dono — faz tudo, incluindo preços e relatórios</option>
        </select>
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
