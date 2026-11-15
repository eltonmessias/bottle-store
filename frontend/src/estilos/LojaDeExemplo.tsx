import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ContextoDeSessao, type Sessao } from '../features/auth/contexto';
import { supabase } from '../lib/supabase';
import { lojaDeExemplo } from './dadosDeExemplo';

/**
 * A aplicação inteira com uma loja inventada, sem sessão e sem servidor.
 *
 * O corte é no `fetch`, e não nas chaves da cache. Foi uma escolha: assim
 * passa-se pela camada que traduz os caminhos em funções do Supabase, pelos
 * hooks e pela cache tal como na loja a sério, e qualquer ecrã novo funciona
 * aqui sem se lhe mexer. Cortar na cache obrigava a saber de cor a chave de
 * cada consulta, e uma chave que mudasse deixava o exemplo a mentir em
 * silêncio.
 *
 * Só em desenvolvimento — a rota não entra na build de produção.
 */

/** O que o Supabase devolveria, se a loja fosse esta. */
function responder(url: string): Response | null {
  const chamada = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/i);
  if (chamada?.[1]) {
    const nome = chamada[1];
    const resposta = lojaDeExemplo().RESPOSTAS[nome];
    if (resposta === undefined) {
      // Uma função sem resposta inventada é um erro visível, e não uma lista
      // vazia que se confunde com "a loja ainda não tem nada".
      return new Response(
        JSON.stringify({
          code: 'P0001',
          hint: 'SEM_EXEMPLO',
          message: `A loja de exemplo não sabe responder a ${nome}.`,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify(resposta), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // O login não é daqui: a sessão vem do contexto, logo abaixo.
  if (/\/auth\/v1\//.test(url)) {
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return null;
}

/**
 * Uma sessão que o `pedir` aceite.
 *
 * Todos os pedidos param antes de sair se não houver sessão — é de propósito,
 * para não se esperar por um 401 que já se sabe. Aqui não há entrada nenhuma,
 * por isso responde-se à pergunta em vez de inventar um token no armazenamento
 * do browser, que o cliente ainda tentaria renovar.
 */
function responderQueHaSessao(): void {
  const auth = supabase.auth as unknown as {
    getSession: () => Promise<{ data: { session: unknown }; error: null }>;
  };
  auth.getSession = async () => ({
    data: { session: { access_token: 'exemplo', user: { id: lojaDeExemplo().EU.id } } },
    error: null,
  });
}

let ligado = false;

/**
 * Põe-se à frente do `fetch` uma vez só.
 *
 * Tudo o que não seja do Supabase segue para o `fetch` verdadeiro — os
 * módulos do Vite, por exemplo, que passam por aqui.
 */
function ligarAoFetch(): void {
  if (ligado) {
    return;
  }
  ligado = true;
  responderQueHaSessao();

  const verdadeiro = window.fetch.bind(window);
  window.fetch = async (entrada, opcoes) => {
    const url =
      typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const inventada = responder(url);
    return inventada ?? verdadeiro(entrada, opcoes);
  };
}

function sessaoDeExemplo(): Sessao {
  return {
    aCarregar: false,
    autenticado: true,
    perfil: lojaDeExemplo().EU,
    erroDeAcesso: null,
    entrar: async () => {},
    sair: async () => {},
  };
}

export function LojaDeExemplo({ children }: { children: ReactNode }) {
  const [montado] = useState(() => {
    ligarAoFetch();
    return {
      cache: new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
      }),
      sessao: sessaoDeExemplo(),
    };
  });

  return (
    <QueryClientProvider client={montado.cache}>
      <ContextoDeSessao.Provider value={montado.sessao}>{children}</ContextoDeSessao.Provider>
    </QueryClientProvider>
  );
}
