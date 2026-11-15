import { createClient } from '@supabase/supabase-js';

/**
 * A ligação ao Supabase.
 *
 * É o único backend da aplicação: a base de dados, a autenticação e as
 * funções que impõem as regras estão todas do outro lado desta variável.
 *
 * A chave anónima é pública — vai no pacote que o telemóvel descarrega, e
 * qualquer pessoa a pode ler. Não é um descuido: ela não dá acesso a nada por
 * si. O que decide o que se pode ver e fazer são as políticas RLS e as
 * funções, e essas olham para o utilizador autenticado, não para a chave.
 * A chave de serviço, essa, nunca aparece aqui — vive na Edge Function.
 */

const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
const CHAVE_ANONIMA = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!URL_BASE || !CHAVE_ANONIMA) {
  // Falhar aqui, no arranque, em vez de deixar cada ecrã falhar à sua
  // maneira mais tarde com "fetch failed" e nenhuma pista do porquê.
  throw new Error(
    'Faltam VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY. ' +
      'Copie o frontend/.env.example para .env.local e preencha-as.',
  );
}

export const supabase = createClient(URL_BASE, CHAVE_ANONIMA, {
  auth: {
    // O token é renovado sozinho antes de expirar. Importa mais do que
    // parece: o token do Supabase dura uma hora, e o nosso durava 24 — sem
    // renovação, o caixa era posto fora a meio do turno.
    autoRefreshToken: true,
    persistSession: true,
    // A sessão vive no localStorage, como vivia antes. Sobrevive a fechar a
    // aplicação, que é o que acontece a um telemóvel ao fim do dia.
    detectSessionInUrl: false,
  },
  global: {
    headers: { 'x-aplicacao': 'bottle-store' },
  },
});

/** O id de quem está autenticado, ou null. Lê-se sem ir à rede. */
export async function idDeQuemEntrou(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}
