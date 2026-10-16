import { registerSW } from 'virtual:pwa-register';

/**
 * Regista o service worker.
 *
 * É ele que mantém os ficheiros da app em cache, para abrir depressa e para
 * continuar a abrir sem internet depois da primeira visita.
 */
export function registarServiceWorker(): void {
  registerSW({
    immediate: true,
    onRegisteredSW(_endereco, registo) {
      // Procura uma versão nova de hora a hora, sem incomodar quem está a
      // vender: a atualização aplica-se na abertura seguinte.
      if (registo) {
        setInterval(() => void registo.update(), 60 * 60 * 1000);
      }
    },
  });
}
