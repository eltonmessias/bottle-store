/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** O projeto Supabase, ex.: https://xxxx.supabase.co */
  readonly VITE_SUPABASE_URL: string;
  /**
   * A chave anónima do projeto.
   *
   * É pública: vai no pacote que o telemóvel descarrega. Não dá acesso a
   * nada por si — quem decide o que se vê e se faz são as políticas RLS e as
   * funções, que olham para o utilizador autenticado. A chave de serviço
   * nunca aparece aqui.
   */
  readonly VITE_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
