import { describe, expect, it } from 'vitest';
import { dataLocalISO } from './data';

// O vitest roda com TZ=America/Campo_Grande (UTC-4, sem horário de verão), o fuso do caso que gerou o defeito.
describe('dataLocalISO', () => {
  it('à noite (22h30 do dia 10 em Campo Grande) continua no dia 10, e não vira dia 11 como no UTC', () => {
    const noite = new Date(2026, 11, 10, 22, 30);
    expect(noite.toISOString().slice(0, 10)).toBe('2026-12-11');   // o jeito antigo (UTC) erra
    expect(dataLocalISO(noite)).toBe('2026-12-10');
  });

  it('virada do dia: 23h59 ainda é o dia, 00h00 já é o seguinte', () => {
    expect(dataLocalISO(new Date(2026, 11, 10, 23, 59, 59))).toBe('2026-12-10');
    expect(dataLocalISO(new Date(2026, 11, 11, 0, 0, 0))).toBe('2026-12-11');
  });

  it('completa mês e dia com zero e atravessa a virada do ano', () => {
    expect(dataLocalISO(new Date(2026, 0, 5, 9))).toBe('2026-01-05');
    expect(dataLocalISO(new Date(2026, 11, 31, 21))).toBe('2026-12-31');
  });

  it('sem argumento usa o dia de hoje do relógio local', () => {
    const agora = new Date();
    const esperado = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
    expect(dataLocalISO()).toBe(esperado);
  });

  it('primeiro e último dia do mês (como os filtros de período montam)', () => {
    expect(dataLocalISO(new Date(2026, 11, 1))).toBe('2026-12-01');
    expect(dataLocalISO(new Date(2026, 12, 0))).toBe('2026-12-31');
    expect(dataLocalISO(new Date(2028, 2, 0))).toBe('2028-02-29');
  });
});
