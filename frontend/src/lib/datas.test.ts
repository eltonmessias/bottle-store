import { describe, expect, it } from 'vitest';
import { formatarData, formatarDataHora, formatarDia, haDias, hoje } from './datas';

describe('formatarDataHora', () => {
  it('mostra a hora no fuso do negócio', () => {
    // 10:30 em UTC são 12:30 em Maputo.
    expect(formatarDataHora('2026-10-16T10:30:00Z')).toContain('12:30');
  });

  it('nunca lança com uma data em falta — era isto que deixava o ecrã escuro', () => {
    expect(formatarDataHora(undefined)).toBe('—');
    expect(formatarDataHora(null)).toBe('—');
    expect(formatarDataHora('')).toBe('—');
  });

  it('nunca lança com uma data que não presta', () => {
    expect(formatarDataHora('não é data')).toBe('—');
    expect(formatarDataHora(Number.NaN)).toBe('—');
    expect(formatarDataHora(new Date('x'))).toBe('—');
  });
});

describe('formatarData', () => {
  it('mostra o dia', () => {
    expect(formatarData('2026-10-16T10:30:00Z')).toContain('16');
  });

  it('aguenta o que não é data', () => {
    expect(formatarData(undefined)).toBe('—');
  });
});

describe('formatarDia', () => {
  it('lê um dia em aaaa-mm-dd sem mudar de fuso', () => {
    expect(formatarDia('2026-10-16')).toContain('16');
  });

  it('aguenta o que não é dia', () => {
    expect(formatarDia('')).toBe('—');
    expect(formatarDia(undefined)).toBe('—');
    expect(formatarDia('outubro')).toBe('—');
  });
});

describe('hoje e haDias', () => {
  it('devolvem datas em formato ISO', () => {
    expect(hoje()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(haDias(7)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('há 7 dias é anterior a hoje', () => {
    expect(haDias(7) < hoje()).toBe(true);
  });
});
