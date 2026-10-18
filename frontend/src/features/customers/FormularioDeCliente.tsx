import { useId, useState } from 'react';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import type { Cliente, ClienteParaGravar } from '../../types/dominio';

/**
 * Criar ou editar um cliente.
 *
 * Só o nome é obrigatório: ao balcão regista-se à pressa, com a fila à frente,
 * e o telefone vem depois. Mas é o telefone que serve para cobrar uma dívida,
 * por isso está logo à vista.
 */
export function FormularioDeCliente({
  cliente,
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  cliente?: Cliente;
  aGravar: boolean;
  erro: unknown;
  aoGravar: (dados: ClienteParaGravar) => void;
  aoCancelar: () => void;
}) {
  const campoNome = useId();
  const campoTelefone = useId();
  const campoNota = useId();

  const [nome, setNome] = useState(cliente?.nome ?? '');
  const [telefone, setTelefone] = useState(cliente?.telefone ?? '');
  const [nota, setNota] = useState(cliente?.nota ?? '');

  const pronto = nome.trim() !== '';

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (pronto) {
          aoGravar({ nome: nome.trim(), telefone: telefone.trim(), nota: nota.trim() });
        }
      }}
    >
      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoNome}>
          Nome
        </label>
        <input
          id={campoNome}
          value={nome}
          autoFocus
          maxLength={120}
          aria-invalid={nome !== '' && !pronto}
          onChange={(evento) => setNome(evento.target.value)}
        />
      </div>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoTelefone}>
          Telefone
        </label>
        <input
          id={campoTelefone}
          type="tel"
          inputMode="tel"
          value={telefone}
          maxLength={40}
          placeholder="84 123 4567"
          onChange={(evento) => setTelefone(evento.target.value)}
        />
      </div>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoNota}>
          Nota
        </label>
        <input
          id={campoNota}
          value={nota}
          maxLength={500}
          placeholder="O que convém lembrar deste cliente"
          onChange={(evento) => setNota(evento.target.value)}
        />
      </div>

      <AvisoDeErro erro={erro} />

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button type="submit" className="botao botao--principal" disabled={!pronto || aGravar}>
          {aGravar ? 'A guardar…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
