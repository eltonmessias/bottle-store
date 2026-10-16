import { createClient } from '@supabase/supabase-js';

/**
 * Cliente do Supabase, usado só para autenticação.
 *
 * Os dados do negócio (produtos, stock, vendas, relatórios) passam sempre pela
 * API do backend — nunca diretamente pelo Supabase.
 */

const url = import.meta.env.VITE_SUPABASE_URL;
const chavePublica = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !chavePublica) {
  throw new Error(
    'Faltam as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY. ' +
      'Copia o frontend/.env.example para .env.local e preenche-as.',
  );
}

export const supabase = createClient(url, chavePublica, {
  auth: {
    // A sessão fica guardada no dispositivo e é renovada sozinha: no balcão,
    // ninguém quer voltar a escrever a password a cada hora.
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
