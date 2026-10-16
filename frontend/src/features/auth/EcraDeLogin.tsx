import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Aviso } from '../../components/Aviso';
import { IconeGarrafa } from '../../components/Icone';
import { useSessao } from './useSessao';

const esquema = z.object({
  email: z.string().min(1, 'O email é obrigatório.').email('Escreva um email válido.'),
  password: z.string().min(1, 'A password é obrigatória.'),
});

type Campos = z.infer<typeof esquema>;

/** Ecrã de entrada. É o único sítio onde se escreve a password. */
export function EcraDeLogin() {
  const { entrar, erroDeAcesso } = useSessao();
  const [erro, setErro] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Campos>({
    resolver: zodResolver(esquema),
    defaultValues: { email: '', password: '' },
  });

  async function aoSubmeter(campos: Campos) {
    setErro(null);
    try {
      await entrar(campos.email, campos.password);
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : 'Não foi possível iniciar sessão.');
    }
  }

  return (
    <main className="entrada">
      <form className="entrada__cartao" onSubmit={handleSubmit(aoSubmeter)} noValidate>
        <div className="entrada__marca">
          <span className="entrada__logotipo">
            <IconeGarrafa />
          </span>
          <div>
            <h1 className="entrada__titulo">Bottle Store</h1>
            <p className="entrada__subtitulo">Gestão e vendas</p>
          </div>
        </div>

        <label className="campo">
          <span className="campo__etiqueta">Email</span>
          <input
            {...register('email')}
            type="email"
            autoComplete="username"
            autoFocus
            inputMode="email"
            placeholder="nome@loja.co.mz"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && <span className="campo__erro">{errors.email.message}</span>}
        </label>

        <label className="campo">
          <span className="campo__etiqueta">Password</span>
          <input
            {...register('password')}
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password && <span className="campo__erro">{errors.password.message}</span>}
        </label>

        {(erro ?? erroDeAcesso) && <Aviso tipo="erro">{erro ?? erroDeAcesso}</Aviso>}

        <button
          className="botao botao--principal botao--grande botao--largo"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'A entrar…' : 'Entrar'}
        </button>

        <p className="entrada__nota">
          As contas são criadas pelo dono da loja. Se não consegue entrar, peça-lhe acesso.
        </p>
      </form>
    </main>
  );
}
