import { InputMoeda } from '../../components/InputMoeda';
import { descontoNaForma, totalAPagar, totalDosAcrescimos, type Ajustes, type FormaLote } from '../../utils/pagarLote';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ');

// Campos opcionais do pagamento em lote: desconto (reduz o valor pago), juros, multa e taxa (somam). Cada um com máscara de moeda (2 casas).
// No computador ficam na mesma linha; no celular, um embaixo do outro (classe .pl-ajustes em index.css).
export function AjustesDoPagamento({ valores, forma, onChange }: { valores: Ajustes; forma: FormaLote; onChange: (v: Ajustes) => void }) {
  const campo = (chave: keyof Ajustes, rotulo: string) => (
    <label className="form-group" style={{ minWidth: 0, gap: 5 }}>
      <span className="form-label">{rotulo}</span>
      <InputMoeda value={valores[chave]} onChange={v => onChange({ ...valores, [chave]: v })} placeholder="0,00" className="pl-moeda" />
    </label>
  );
  const comDesconto = forma === 'conta';
  return (
    <div style={{ marginTop: 14 }}>
      <div className="form-label" style={{ marginBottom: 6 }}>Desconto, juros, multa e taxa (R$, opcional)</div>
      <div className="pl-ajustes" data-cols={comDesconto ? 4 : 3}>
        {comDesconto && campo('desconto', 'Desconto')}
        {campo('juros', 'Juros')}
        {campo('multa', 'Multa')}
        {campo('taxa', 'Taxa')}
      </div>
      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6, lineHeight: 1.5 }}>
        {comDesconto
          ? 'O desconto reduz o valor pago e fica registrado como entrada ("Descontos obtidos"). Juros, multa e taxa são lançados à parte, cada um na sua categoria.'
          : 'No cartão, juros, multa e taxa viram compras à vista no cartão, cada uma na sua categoria. O desconto só vale pagando pela conta.'}
      </p>
    </div>
  );
}

// Conta de quanto vai sair: contas − desconto + juros + multa + taxa
export function ResumoDoPagamento({ totalDasContas, ajustes, forma }: { totalDasContas: number; ajustes: Ajustes; forma: FormaLote }) {
  const desconto = descontoNaForma(ajustes, forma);
  const acrescimos = totalDosAcrescimos(ajustes);
  const linha = (rotulo: string, valor: string, cor?: string) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, color: cor }}>
      <span>{rotulo}</span><span style={{ whiteSpace: 'nowrap' }}>{valor}</span>
    </div>
  );
  return (
    <div style={{ margin: '10px 2px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
      {linha('Valor das contas', brl(totalDasContas))}
      {desconto > 0 && linha('Desconto', `− ${brl(desconto)}`, 'var(--green)')}
      {acrescimos > 0 && linha('Juros, multa e taxa', `+ ${brl(acrescimos)}`, 'var(--red)')}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15, fontWeight: 600, borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <span>Total a pagar</span><span style={{ whiteSpace: 'nowrap' }}>{brl(totalAPagar(totalDasContas, ajustes, forma))}</span>
      </div>
    </div>
  );
}
