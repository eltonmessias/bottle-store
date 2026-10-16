// Preparação comum a todos os testes do frontend.
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Cada teste começa com o ecrã limpo.
afterEach(() => {
  cleanup();
});
