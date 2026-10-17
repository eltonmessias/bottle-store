import { useEffect, useState } from 'react';

/**
 * Abaixo de 64rem não há espaço para catálogo e venda lado a lado: é o balcão
 * ao telemóvel. O mesmo ponto de corte da moldura, escrito uma vez.
 */
const ESTREITO = '(max-width: 63.999rem)';

function medir(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(ESTREITO).matches;
}

/**
 * O ecrã é estreito?
 *
 * Há decisões que o CSS não consegue tomar — num ecrã estreito a venda deixa
 * de ser uma coluna e passa a ser uma folha que se abre, e isso muda o que se
 * desenha, não só o aspeto.
 */
export function useEcraEstreito(): boolean {
  const [estreito, setEstreito] = useState(medir);

  useEffect(() => {
    // Em jsdom, e em qualquer sítio sem `matchMedia`, fica-se pelo balcão largo.
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const lista = window.matchMedia(ESTREITO);
    function aoMudar() {
      setEstreito(lista.matches);
    }
    // Entre a primeira medição e este efeito o ecrã pode ter rodado.
    aoMudar();
    lista.addEventListener('change', aoMudar);
    return () => lista.removeEventListener('change', aoMudar);
  }, []);

  return estreito;
}
