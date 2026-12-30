import { describe, expect, it } from 'vitest';
import { textoDoCampoData } from './campoDataNovo';

describe('textoDoCampoData', () => {
  it('data em dia/mês/ano', () => {
    expect(textoDoCampoData('2026-12-30')).toBe('30/12/2026');
    expect(textoDoCampoData('2026-12-30T12:00:00')).toBe('30/12/2026');
  });
  it('mês em mês/ano', () => {
    expect(textoDoCampoData('2027-06', 'month')).toBe('06/2027');
    expect(textoDoCampoData('2027-06-01', 'month')).toBe('06/2027');
  });
  it('vazio mostra o formato', () => {
    expect(textoDoCampoData('')).toBe('dd/mm/aaaa');
    expect(textoDoCampoData('', 'month')).toBe('mm/aaaa');
    expect(textoDoCampoData('ontem')).toBe('dd/mm/aaaa');
  });
});
