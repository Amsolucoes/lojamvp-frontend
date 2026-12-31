// Selo "2/5" ao lado do nome de uma compra parcelada (cartão e movimentos).
export function SeloParcela({ parcela }: { parcela: string | null | undefined }) {
  if (!parcela) return null;
  const [n, t] = parcela.split('/');
  const texto = n && t ? `Parcela ${n} de ${t}` : `Parcela ${parcela}`;
  return <span className="fn-parc-selo" title={texto} aria-label={texto}>{parcela}</span>;
}
