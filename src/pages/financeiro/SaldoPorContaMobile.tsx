import { BankBadge } from '../../utils/bancos';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const cor = (n: number) => (n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--text-1)');

export interface ContaSaldo { id: string; nome: string; saldoAtual: number; ativa: boolean; banco?: string | null; limite: number; }

// Card "Saldo por conta" da tela inicial do Financeiro no celular.
export function SaldoPorContaMobile({ contas, carregando }: { contas: ContaSaldo[]; carregando?: boolean }) {
  const ativas = contas.filter(c => c.ativa);
  const total = ativas.reduce((s, c) => s + c.saldoAtual, 0);
  return (
    <div className="card fm-card">
      <div className="fm-card-kicker">Saldo por conta</div>
      {carregando ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}><div className="layout-spinner" style={{ width: 22, height: 22 }} /></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          {ativas.map(c => (
            <div key={c.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span style={{ color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <BankBadge bancoId={c.banco} tamanho={16} /> {c.nome}
                </span>
                <strong style={{ color: cor(c.saldoAtual) }}>{fmt(c.saldoAtual)}</strong>
              </div>
              {c.limite > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 2, paddingLeft: 22 }}>
                  <span style={{ color: 'var(--text-3)' }}>Cheque especial</span>
                  <span style={{ color: 'var(--text-2)' }}>
                    {fmt(Math.max(0, c.limite - Math.abs(Math.min(0, c.saldoAtual))))} / {fmt(c.limite)}
                  </span>
                </div>
              )}
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 4, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-3)' }}>Total</span>
            <strong style={{ color: cor(total) }}>{fmt(total)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
