// Regras puras do "Parcelar saldo" da fatura do cartão (o valor da parcela é o do banco; nenhum juros é calculado aqui).

export const MIN_PARCELAS_SALDO = 2;
export const MAX_PARCELAS_SALDO = 24;

// Mês sugerido para a 1ª parcela ("yyyy-MM"): o seguinte ao da fatura em que o saldo está
export function mesPadraoDaPrimeiraParcela(ano: number, mes: number): string {
  const virou = mes === 12;
  return `${virou ? ano + 1 : ano}-${String(virou ? 1 : mes + 1).padStart(2, '0')}`;
}

const emCentavos = (n: number) => Math.round(n * 100) / 100;

// Total (parcelas × valor), diferença para o saldo (juros; negativa = desconto) e se os dados já permitem parcelar
export function resumoDoParcelamento(saldo: number, parcelas: number, valorParcela: number) {
  const total = emCentavos(valorParcela * parcelas);
  const pronto = Number.isInteger(parcelas) && parcelas >= MIN_PARCELAS_SALDO && parcelas <= MAX_PARCELAS_SALDO && valorParcela > 0;
  return { pronto, total, diferenca: emCentavos(total - saldo) };
}
