export const FORMAS_PAGAMENTO: { v: string; t: string }[] = [
  { v: 'pix', t: 'Pix' }, { v: 'boleto', t: 'Boleto' }, { v: 'debito', t: 'Débito' }, { v: 'credito', t: 'Crédito' },
  { v: 'dinheiro', t: 'Dinheiro' }, { v: 'transferencia', t: 'Transferência' }, { v: 'outro', t: 'Outro' },
];
export const rotuloForma = (v?: string | null) => FORMAS_PAGAMENTO.find(f => f.v === v)?.t ?? '';


// "Forma de pagamento (opcional)": usada ao pagar contas e ao criar uma conta que já nasce paga.
export function SeletorFormaPagamento({ valor, onChange, style }: { valor: string; onChange: (v: string) => void; style?: React.CSSProperties }) {
  return (
    <div className="form-group" style={style}>
      <label className="form-label">Forma de pagamento (opcional)</label>
      <select value={valor} onChange={e => onChange(e.target.value)}>
        <option value="">Não informar</option>
        {FORMAS_PAGAMENTO.map(f => <option key={f.v} value={f.v}>{f.t}</option>)}
      </select>
    </div>
  );
}
