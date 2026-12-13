import type { Candidato, LinhaExtrato } from '../../../utils/conciliacao';

export const candidato = (o: Partial<Candidato> = {}): Candidato => ({
  lancamentoId: 'lanc-1', descricao: 'Aluguel da loja', valor: 1200, vencimento: '2026-12-02T12:00:00Z', pontos: 160,
  motivo: 'mesmo valor, vence 1 dia antes, descrição parecida', valorDiferente: false, ...o,
});

export const linhaExtrato = (o: Partial<LinhaExtrato> = {}): LinhaExtrato => ({
  id: 'linha-1', importacaoId: 'imp-1', contaBancariaId: 'conta-1', data: '2026-12-03T12:00:00Z', valor: -1200, descricao: 'ALUGUEL LOJA IMOBILIÁRIA', tipo: 'DEBIT',
  status: 'pendente', decisao: null, lancamentoId: null, lancamento: null,
  sugestao: { candidatos: [candidato()], jaLancado: null, dica: null, textoDica: null, ambigua: false }, decididoEm: null, decididoPorNome: null, ...o,
});

export const contas = [
  { id: 'conta-1', nome: 'Santander', ativa: true, banco: 'santander' },
  { id: 'conta-2', nome: 'Caixa da loja', ativa: true, banco: null },
  { id: 'conta-3', nome: 'Antiga', ativa: false, banco: null },
];

export const totais = (o: Record<string, number> = {}) => ({ pendente: 2, conciliada: 1, criada: 0, ignorada: 0, ...o });
