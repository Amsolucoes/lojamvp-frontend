// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { alternarClaroEscuro, estaEscuro } from './temaClaroEscuro';

beforeEach(() => { localStorage.clear(); document.documentElement.className = ''; });

describe('claro/escuro', () => {
  it('sem tema salvo está no escuro (o padrão)', () => {
    expect(estaEscuro()).toBe(true);
  });
  it('do escuro vai para o claro azul, que é o padrão claro', () => {
    alternarClaroEscuro();
    expect(estaEscuro()).toBe(false);
    expect(document.documentElement.classList.contains('theme-light-blue')).toBe(true);
    expect(localStorage.getItem('loja:tema')).toBe('theme-light-blue');
  });
  it('do claro volta para o escuro', () => {
    alternarClaroEscuro();
    alternarClaroEscuro();
    expect(estaEscuro()).toBe(true);
    expect(document.documentElement.classList.contains('theme-light-blue')).toBe(false);
  });
  it('lembra qual claro você escolheu (verde) ao voltar do escuro', () => {
    localStorage.setItem('loja:tema', 'theme-light-green');
    expect(estaEscuro()).toBe(false);
    alternarClaroEscuro();           // → escuro
    expect(estaEscuro()).toBe(true);
    alternarClaroEscuro();           // → volta para o verde
    expect(localStorage.getItem('loja:tema')).toBe('theme-light-green');
  });
});
