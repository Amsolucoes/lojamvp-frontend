// Seletor de banco em grade da janela "Nova conta" do novo financeiro (celular), como no protótipo.
import { BANCOS } from './bancos';
import { contemTexto } from './texto';

/** Os bancos que aparecem logo de cara, na ordem do protótipo. */
export const BANCOS_PRINCIPAIS = ['nubank', 'itau', 'bradesco', 'santander', 'bb', 'caixa', 'inter', 'c6', 'btgpactual', 'picpay', 'mercadopago', 'sicredi'] as const;

const CURTOS: Record<string, string> = { bb: 'B. Brasil', mercadopago: 'M. Pago', caixa: 'Caixa', btgpactual: 'BTG', inter: 'Inter' };

/** Nome que cabe embaixo do ícone: "Banco do Brasil" vira "B. Brasil"; nomes longos ficam só com a primeira palavra. */
export function nomeCurtoDoBanco(id: string, nome: string): string {
  if (CURTOS[id]) return CURTOS[id];
  if (nome.length <= 10) return nome;
  const primeira = nome.split(/[\s—-]+/)[0];
  return primeira.length >= 3 ? primeira : nome.slice(0, 10);
}

export const bancosPrincipais = () => BANCOS_PRINCIPAIS.map(id => BANCOS.find(b => b.id === id)).filter((b): b is (typeof BANCOS)[number] => !!b);

/** Os outros bancos (fora dos principais e do "Outro"), filtrados pela busca. */
export function outrosBancos(busca: string) {
  const principais = new Set<string>(BANCOS_PRINCIPAIS);
  return BANCOS.filter(b => b.id !== 'outro' && !principais.has(b.id) && (!busca.trim() || contemTexto(b.nome, busca)));
}

/** O banco escolhido está fora da grade principal (então a lista completa já abre aberta). */
export const bancoForaDosPrincipais = (id: string) => !!id && id !== 'outro' && !(BANCOS_PRINCIPAIS as readonly string[]).includes(id);
