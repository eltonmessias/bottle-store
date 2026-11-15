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
import type { Papel, Perfil } from '../../types/dominio';
import { useSessao } from '../auth/useSessao';
import {
  useDevolverAcesso,
  useMudarPapel,
  useRegistarUtilizador,
  useReporPassword,
  useRetirarAcesso,
  useUtilizadores,
} from './useUtilizadores';

/**
 * Quem usa a loja.
 *
 * A conta inteira — email, password e papel — vive aqui. Deixou de haver uma
 * segunda lista noutra consola para manter em paralelo, que era de onde vinha
 * a confusão de apagar alguém num sítio e ele continuar a aparecer no outro.
 */
export function EcraDeUtilizadores() {
  const [aRegistar, setARegistar] = useState(false);
  const [aRepor, setARepor] = useState<Perfil | null>(null);
  const { perfil } = useSessao();
  const { data, isPending, error, refetch, isFetching } = useUtilizadores();
  const registar = useRegistarUtilizador();
  const mudarPapel = useMudarPapel();
  const retirar = useRetirarAcesso();
  const devolver = useDevolverAcesso();
  const reporPassword = useReporPassword();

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
        Dê um email, uma password inicial e um papel. Diga-lhe a password em pessoa — ela pode
        mudá-la depois, no seu próprio perfil. Se alguém a esquecer, é você que a repõe aqui.
        Retirar o acesso fecha a porta sem apagar ninguém: o nome fica, porque é dele que vêm as
        vendas que a pessoa registou.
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
            texto="Dê entrada a alguém com um email, uma password inicial e um papel."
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

                    <button
                      type="button"
                      className="botao botao--pequeno"
                      onClick={() => setARepor(utilizador)}
                    >
                      Repor password
                    </button>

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

      {aRepor && (
        <Modal
          titulo={`Repor a password de ${aRepor.nome}`}
          aoFechar={() => {
            reporPassword.reset();
            setARepor(null);
          }}
        >
          <FormularioDePassword
            aGravar={reporPassword.isPending}
            erro={reporPassword.error}
            aoCancelar={() => {
              reporPassword.reset();
              setARepor(null);
            }}
            aoGravar={(password) =>
              reporPassword.mutate(
                { id: aRepor.id, password },
                {
                  onSuccess: () => {
                    reporPassword.reset();
                    setARepor(null);
                  },
                },
              )
            }
          />
        </Modal>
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

/** O mínimo de caracteres da password, o mesmo que o backend exige. */
const MINIMO_DA_PASSWORD = 10;

function FormularioDeAcesso({
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  aGravar: boolean;
  erro: unknown;
  aoGravar: (dados: { email: string; password: string; nome: string; papel: Papel }) => void;
  aoCancelar: () => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [papel, setPapel] = useState<Papel>('caixa');

  const emailValido = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const passwordValida = password.length >= MINIMO_DA_PASSWORD;
  const prontoAGravar = emailValido && passwordValida && nome.trim() !== '';

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (prontoAGravar) {
          aoGravar({ email: email.trim(), password, nome: nome.trim(), papel });
        }
      }}
    >
      <label className="campo">
        <span className="campo__etiqueta">Email</span>
        <input
          value={email}
          type="email"
          autoFocus
          autoCapitalize="off"
          placeholder="nome@exemplo.co.mz"
          aria-invalid={email !== '' && !emailValido}
          onChange={(evento) => setEmail(evento.target.value)}
        />
        {email !== '' && !emailValido && (
          <span className="campo__erro">Este email não parece válido.</span>
        )}
      </label>

      <label className="campo">
        <span className="campo__etiqueta">Password inicial</span>
        <input
          value={password}
          type="password"
          autoComplete="new-password"
          aria-invalid={password !== '' && !passwordValida}
          onChange={(evento) => setPassword(evento.target.value)}
        />
        <span className="campo__dica">
          Pelo menos {MINIMO_DA_PASSWORD} caracteres. Diga-lha em pessoa; ela muda-a depois.
        </span>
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

/**
 * A password nova de alguém da equipa.
 *
 * Escreve-se duas vezes de propósito: esta password é dita em voz alta a quem
 * a vai usar, e uma letra trocada tranca a pessoa de fora sem ninguém
 * perceber porquê. Não se mostra a antiga — não há como, nem faria falta.
 */
function FormularioDePassword({
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  aGravar: boolean;
  erro: unknown;
  aoGravar: (password: string) => void;
  aoCancelar: () => void;
}) {
  const [password, setPassword] = useState('');
  const [repetida, setRepetida] = useState('');

  const curta = password !== '' && password.length < MINIMO_DA_PASSWORD;
  const diferente = repetida !== '' && repetida !== password;
  const pronto = password.length >= MINIMO_DA_PASSWORD && repetida === password;

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (pronto) {
          aoGravar(password);
        }
      }}
    >
      <label className="campo">
        <span className="campo__etiqueta">Password nova</span>
        <input
          value={password}
          type="password"
          autoFocus
          autoComplete="new-password"
          aria-invalid={curta}
          onChange={(evento) => setPassword(evento.target.value)}
        />
        <span className={curta ? 'campo__erro' : 'campo__dica'}>
          Pelo menos {MINIMO_DA_PASSWORD} caracteres. Diga-lha em pessoa.
        </span>
      </label>

      <label className="campo">
        <span className="campo__etiqueta">Outra vez</span>
        <input
          value={repetida}
          type="password"
          autoComplete="new-password"
          aria-invalid={diferente}
          onChange={(evento) => setRepetida(evento.target.value)}
        />
        {diferente && <span className="campo__erro">As duas não são iguais.</span>}
      </label>

      {erro ? <Aviso tipo="erro">{mensagemDoErro(erro)}</Aviso> : null}

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button type="submit" className="botao botao--principal" disabled={aGravar || !pronto}>
          {aGravar ? 'A repor…' : 'Repor password'}
        </button>
      </div>
    </form>
  );
}
