import { describe, expect, it } from 'vitest';
import { erroDaMeta, formDaMeta, formMetaVazio, ICONES_META, montarMeta, type FormMeta } from './metasNovo';

const ok = (o: Partial<FormMeta> = {}): FormMeta => ({ ...formMetaVazio(), nome: ' Viagem ', valorAlvo: 5000, ...o });

describe('metasNovo', () => {
  it('começa vazia com o primeiro ícone', () => {
    expect(formMetaVazio()).toEqual({ nome: '', icone: ICONES_META[0], valorAlvo: 0, valorGuardado: 0, dataAlvo: '' });
  });
  it('o formulário vem dos dados da meta (data só com ano e mês)', () => {
    expect(formDaMeta({ id: 'm', nome: 'Reserva', icone: '🛡️', valorAlvo: 100, valorGuardado: 20, dataAlvo: '2027-06-01T00:00:00', porMes: null })).toEqual({ nome: 'Reserva', icone: '🛡️', valorAlvo: 100, valorGuardado: 20, dataAlvo: '2027-06' });
    expect(formDaMeta({ id: 'm', nome: 'X', icone: null, valorAlvo: 1, valorGuardado: 0, dataAlvo: null, porMes: null })).toMatchObject({ icone: ICONES_META[0], dataAlvo: '' });
  });
  it('valida', () => {
    expect(erroDaMeta(ok())).toBeNull();
    expect(erroDaMeta(ok({ nome: ' ' }))).toBe('Dê um nome à meta.');
    expect(erroDaMeta(ok({ valorAlvo: 0 }))).toMatch(/juntar/);
    expect(erroDaMeta(ok({ valorGuardado: -1 }))).toMatch(/negativo/);
    expect(erroDaMeta(ok({ dataAlvo: '2027-13' }))).toBe('Escolha um mês válido.');
    expect(erroDaMeta(ok({ dataAlvo: '2027-06' }))).toBeNull();
  });
  it('monta o envio com o primeiro dia do mês', () => {
    expect(montarMeta(ok({ dataAlvo: '2027-06', valorGuardado: 300 }))).toEqual({ nome: 'Viagem', icone: ICONES_META[0], valorAlvo: 5000, valorGuardado: 300, dataAlvo: '2027-06-01' });
    expect(montarMeta(ok()).dataAlvo).toBeNull();
  });
});
