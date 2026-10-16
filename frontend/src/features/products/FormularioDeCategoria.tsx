import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { mensagemDoErro } from '../../lib/api';

/** Criar uma categoria (ex.: Cerveja, Vinho, Cigarros). */
export function FormularioDeCategoria({
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  aGravar: boolean;
  erro: unknown;
  aoGravar: (nome: string) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState('');
  const vazio = nome.trim() === '';

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!vazio) {
          aoGravar(nome.trim());
        }
      }}
    >
      <label className="campo">
        <span className="campo__etiqueta">Nome da categoria</span>
        <input
          value={nome}
          autoFocus
          maxLength={80}
          placeholder="Cerveja"
          onChange={(evento) => setNome(evento.target.value)}
        />
      </label>

      {erro ? <Aviso tipo="erro">{mensagemDoErro(erro)}</Aviso> : null}

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button type="submit" className="botao botao--principal" disabled={aGravar || vazio}>
          {aGravar ? 'A guardar…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
