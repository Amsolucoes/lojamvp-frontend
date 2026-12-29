// Criar, editar e excluir metas de guardar dinheiro, no novo financeiro (celular).
import type { MetaPlano } from './planejarNovo';

export const ICONES_META = ['🎯', '🏖️', '✈️', '🚗', '🏠', '🎓', '💍', '🛡️', '💻', '📱', '🎁', '🐷'];

export interface FormMeta { nome: string; icone: string; valorAlvo: number; valorGuardado: number; dataAlvo: string } // dataAlvo: AAAA-MM ou vazio

export const formMetaVazio = (): FormMeta => ({ nome: '', icone: ICONES_META[0], valorAlvo: 0, valorGuardado: 0, dataAlvo: '' });

export const formDaMeta = (m: MetaPlano): FormMeta => ({
  nome: m.nome, icone: m.icone ?? ICONES_META[0], valorAlvo: m.valorAlvo, valorGuardado: m.valorGuardado, dataAlvo: m.dataAlvo ? m.dataAlvo.slice(0, 7) : '',
});

export function erroDaMeta(f: FormMeta): string | null {
  if (!f.nome.trim()) return 'Dê um nome à meta.';
  if (!(f.valorAlvo > 0)) return 'Informe quanto você quer juntar.';
  if (f.valorGuardado < 0) return 'O valor já guardado não pode ser negativo.';
  if (f.dataAlvo && !/^\d{4}-(0[1-9]|1[0-2])$/.test(f.dataAlvo)) return 'Escolha um mês válido.';
  return null;
}

export const montarMeta = (f: FormMeta) => ({
  nome: f.nome.trim(), icone: f.icone, valorAlvo: f.valorAlvo, valorGuardado: f.valorGuardado, dataAlvo: f.dataAlvo ? `${f.dataAlvo}-01` : null,
});
