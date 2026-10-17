// Preparação comum a todos os testes do frontend.
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

/*
 * Um segundo — o valor por omissão — é pouco quando vinte ficheiros de teste
 * correm ao mesmo tempo: um ecrã que normalmente aparece em 50ms passa a
 * falhar de vez em quando, sem nada estar partido.
 */
configure({ asyncUtilTimeout: 3000 });

// Cada teste começa com o ecrã limpo.
afterEach(() => {
  cleanup();
});
