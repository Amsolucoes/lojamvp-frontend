const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export interface Vencimento { id: string; descricao: string; tipo: string; valor: number; vencimento: string; origem: string; }

// "Próximos vencimentos" da tela inicial do Financeiro no celular.
export function ProximosVencimentosMobile({ alertas, carregando, limite = 4 }: { alertas: Vencimento[]; carregando?: boolean; limite?: number }) {
  const proximos = alertas.slice(0, limite);
  return (
    <>
      <h3 className="fm-secao-titulo">Próximos vencimentos</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
        {carregando ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}><div className="layout-spinner" style={{ width: 22, height: 22 }} /></div>
        ) : proximos.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Nada vencendo nos próximos dias.</p>
        ) : proximos.map(p => (
          <div key={p.id} className="card fm-card-linha">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.descricao}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>
                {new Date(p.vencimento).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
              </div>
            </div>
            <div style={{ fontSize: 14, color: p.tipo === 'pagar' ? 'var(--red)' : 'var(--green)', whiteSpace: 'nowrap' }}>
              {fmt(p.valor)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
