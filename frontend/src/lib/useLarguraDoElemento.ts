import { useEffect, useRef, useState } from 'react';

/**
 * Quanto espaço tem este elemento, em pixéis.
 *
 * Há desenho que o CSS não resolve: um gráfico precisa de saber a largura
 * real para decidir quantos rótulos cabem no eixo. Sem essa medida, a saída é
 * sempre a mesma — pôr uma largura mínima e deixar o utilizador arrastar de
 * lado, que é precisamente o que não se quer num telemóvel.
 *
 * Devolve 0 enquanto não houver medida (primeiro render, ou onde não existe
 * `ResizeObserver`), para quem usa poder escolher um valor de recurso.
 */
export function useLarguraDoElemento<T extends HTMLElement>() {
  const alvo = useRef<T>(null);
  const [largura, setLargura] = useState(0);

  useEffect(() => {
    const no = alvo.current;
    if (!no || typeof ResizeObserver !== 'function') {
      return;
    }

    const observador = new ResizeObserver((entradas) => {
      const medida = entradas[0]?.contentRect.width ?? 0;
      setLargura(Math.round(medida));
    });
    observador.observe(no);

    return () => observador.disconnect();
  }, []);

  return { alvo, largura };
}
