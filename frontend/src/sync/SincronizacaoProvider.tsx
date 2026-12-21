import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ContextoDeSincronizacao, type EstadoDaSincronizacao } from './contexto';
import { operacoesNaFila, sincronizar } from './outbox';

/** De quanto em quanto tempo se tenta enviar a fila, estando online. */
const INTERVALO = 30_000;

/**
 * Envia a fila quando a ligação volta.
 *
 * Tenta quando o browser diz que voltou a haver rede, e de tempos a tempos —
 * o evento `online` mente com alguma frequência (rede sem internet), por isso
 * não se confia só nele.
 */
export function SincronizacaoProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [porEnviar, setPorEnviar] = useState(0);
  const [recusadas, setRecusadas] = useState(0);
  const [aEsperaDaCaixa, setAEsperaDaCaixa] = useState(0);
  const [aSincronizar, setASincronizar] = useState(false);
  const aCorrer = useRef(false);
  const cache = useQueryClient();

  const atualizarContagem = useCallback(async () => {
    const fila = await operacoesNaFila();
    setPorEnviar(fila.filter((operacao) => !operacao.recusada).length);
    setRecusadas(fila.filter((operacao) => operacao.recusada).length);
    setAEsperaDaCaixa(
      fila.filter((operacao) => operacao.aEsperaDaCaixa && !operacao.recusada).length,
    );
  }, []);

  const sincronizarAgora = useCallback(async () => {
    // Duas sincronizações ao mesmo tempo enviariam as mesmas operações duas
    // vezes; o backend aguenta (é idempotente), mas é trabalho a dobrar.
    if (aCorrer.current) {
      return;
    }
    aCorrer.current = true;
    setASincronizar(true);
    try {
      const resultado = await sincronizar();
      if (resultado.enviadas > 0) {
        // O stock mudou no servidor: reler tudo o que depende dele.
        void cache.invalidateQueries();
      }
    } finally {
      aCorrer.current = false;
      setASincronizar(false);
      await atualizarContagem();
    }
  }, [cache, atualizarContagem]);

  useEffect(() => {
    // Ler a fila guardada no dispositivo é sincronizar com um sistema externo
    // (IndexedDB) — é exatamente para isto que o efeito serve.
    // oxlint-disable-next-line set-state-in-effect
    void atualizarContagem();

    function ficouOnline() {
      setOnline(true);
      void sincronizarAgora();
    }
    function ficouOffline() {
      setOnline(false);
    }

    window.addEventListener('online', ficouOnline);
    window.addEventListener('offline', ficouOffline);
    const relogio = window.setInterval(() => {
      if (navigator.onLine) {
        void sincronizarAgora();
      }
    }, INTERVALO);

    return () => {
      window.removeEventListener('online', ficouOnline);
      window.removeEventListener('offline', ficouOffline);
      window.clearInterval(relogio);
    };
  }, [sincronizarAgora, atualizarContagem]);

  const valor = useMemo<EstadoDaSincronizacao>(
    () => ({
      online,
      porEnviar,
      recusadas,
      aEsperaDaCaixa,
      aSincronizar,
      sincronizarAgora,
      atualizarContagem,
    }),
    [
      online,
      porEnviar,
      recusadas,
      aEsperaDaCaixa,
      aSincronizar,
      sincronizarAgora,
      atualizarContagem,
    ],
  );

  return (
    <ContextoDeSincronizacao.Provider value={valor}>{children}</ContextoDeSincronizacao.Provider>
  );
}
