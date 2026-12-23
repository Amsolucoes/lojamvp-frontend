import { describe, expect, it } from 'vitest';
import { CABECALHO_CORRELATION, novoCorrelationId } from './correlationId';

describe('novoCorrelationId', () => {
  it('gera ids válidos para o backend (letras, números, - e _ até 64) e diferentes', () => {
    const a = novoCorrelationId(), b = novoCorrelationId();
    expect(a).toMatch(/^[A-Za-z0-9\-_.:]{1,64}$/);
    expect(a).not.toBe(b);
  });
  it('usa o nome de header que a API espera', () => {
    expect(CABECALHO_CORRELATION).toBe('X-Correlation-Id');
  });
});
