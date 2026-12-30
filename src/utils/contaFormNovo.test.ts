import { describe, expect, it } from 'vitest';
import { bancoForaDosPrincipais, bancosPrincipais, BANCOS_PRINCIPAIS, nomeCurtoDoBanco, outrosBancos } from './contaFormNovo';

describe('contaFormNovo', () => {
  it('os principais existem todos, na ordem do protótipo', () => {
    expect(bancosPrincipais().map(b => b.id)).toEqual([...BANCOS_PRINCIPAIS]);
    expect(bancosPrincipais()).toHaveLength(12);
  });
  it('nomes curtos para caber embaixo do ícone', () => {
    expect(nomeCurtoDoBanco('bb', 'Banco do Brasil')).toBe('B. Brasil');
    expect(nomeCurtoDoBanco('mercadopago', 'Mercado Pago')).toBe('M. Pago');
    expect(nomeCurtoDoBanco('nubank', 'Nubank')).toBe('Nubank');
    expect(nomeCurtoDoBanco('bancodonordeste', 'Banco do Nordeste')).toBe('Banco');
    expect(nomeCurtoDoBanco('brb', 'BRB — Banco de Brasília')).toBe('BRB');
    expect(nomeCurtoDoBanco('x', 'Ab Cdefghijklm')).toBe('Ab Cdefghi');
  });
  it('outros bancos: sem os principais nem o "Outro", e com busca sem acento', () => {
    const todos = outrosBancos('');
    expect(todos.some(b => b.id === 'nubank')).toBe(false);
    expect(todos.some(b => b.id === 'outro')).toBe(false);
    expect(todos.some(b => b.id === 'xp')).toBe(true);
    expect(outrosBancos('efi').map(b => b.id)).toEqual(['efibank']);
    expect(outrosBancos('zzzz')).toEqual([]);
  });
  it('banco fora dos principais', () => {
    expect(bancoForaDosPrincipais('xp')).toBe(true);
    expect(bancoForaDosPrincipais('nubank')).toBe(false);
    expect(bancoForaDosPrincipais('')).toBe(false);
    expect(bancoForaDosPrincipais('outro')).toBe(false);
  });
});
