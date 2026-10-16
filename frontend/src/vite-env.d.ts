/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base da API do backend, ex.: http://localhost:8080/api */
  readonly VITE_API_URL: string;
  /** URL do projeto Supabase. */
  readonly VITE_SUPABASE_URL: string;
  /** Chave pública (anon) do Supabase. Nunca a chave de serviço. */
  readonly VITE_SUPABASE_ANON_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
