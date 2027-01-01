import { describe, expect, it } from 'vitest';
import { emailMascarado, ESPERA_REENVIO_SEGUNDOS, tokenDaUrl } from './confirmacaoEmail';

describe('tokenDaUrl', () => {
  it('pega o token do link do e-mail', () => {
    expect(tokenDaUrl('?token=abc_DEF-123')).toBe('abc_DEF-123');
    expect(tokenDaUrl('?x=1&token=zzz')).toBe('zzz');
  });
  it('sem token ou vazio devolve null', () => {
    expect(tokenDaUrl('')).toBeNull();
    expect(tokenDaUrl('?token=')).toBeNull();
    expect(tokenDaUrl('?outro=1')).toBeNull();
    expect(tokenDaUrl('?token=%20%20')).toBeNull();
  });
});

describe('emailMascarado', () => {
  it('esconde o meio do usuário e mantém o domínio', () => {
    expect(emailMascarado('joao.silva@gmail.com')).toBe('j***@gmail.com');
    expect(emailMascarado('a@x.com')).toBe('a***@x.com');
  });
  it('valor estranho não quebra', () => {
    expect(emailMascarado('')).toBe('');
    expect(emailMascarado('semarroba')).toBe('semarroba');
  });
});

describe('espera para reenviar', () => {
  it('é de 60 segundos', () => { expect(ESPERA_REENVIO_SEGUNDOS).toBe(60); });
});
