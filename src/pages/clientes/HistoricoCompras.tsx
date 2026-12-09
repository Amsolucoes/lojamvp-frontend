import type { Venda } from '../../types';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Parte da compra que ficou na carteira (fiado): a linha dessa compra fica marcada de vermelho
export const naCarteira = (v: Venda) => (v.valorCarteira ?? 0) > 0;

// Compras de um cliente, da mais recente para a mais antiga
export function comprasDoCliente(vendas: Venda[], clienteId: string): Venda[] {
  return vendas
    .filter(v => v.clienteId === clienteId)
    .sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime());
}

// Itens de uma compra: "2× Brinco". Item cancelado aparece riscado em vermelho; brinde leva "(brinde)".
export function ItensDaCompra({ venda }: { venda: Venda }) {
  if (venda.itens.length === 0) return <span className="cli-vazio">—</span>;
  return (
    <div className="cli-hist-itens">
      {venda.itens.map((i, idx) => (
        <div key={i.id ?? idx} className={i.cancelado ? 'cli-hist-item cancelado' : 'cli-hist-item'}>
          {i.quantidade}× {i.nomeProduto}{i.bonificacao ? ' (brinde)' : ''}{i.cancelado ? ' — cancelado' : ''}
        </div>
      ))}
    </div>
  );
}

const classeDoPagamento = (forma: string) => `badge badge-${forma === 'pix' ? 'blue' : forma === 'dinheiro' ? 'green' : 'accent'}`;

// Histórico de compras do cliente (tabela no computador, cartões no celular). A coluna Carteira só aparece em lojas com caixa.
export function HistoricoCompras({ vendas, clienteId, mostrarCarteira }: { vendas: Venda[]; clienteId: string; mostrarCarteira: boolean }) {
  const compras = comprasDoCliente(vendas, clienteId);
  return (
    <>
      <div className="table-wrap cli-hist-desktop">
        <table>
          <thead>
            <tr>
              <th>Data</th><th>Itens</th><th>Pagamento</th>
              {mostrarCarteira && <th style={{ textAlign: 'right' }}>Carteira</th>}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {compras.map(v => (
              <tr key={v.id} className={naCarteira(v) ? 'cli-hist-carteira' : undefined}>
                <td style={{ color: 'var(--text-3)', fontSize: 12 }}>{new Date(v.criadaEm).toLocaleDateString('pt-BR')}</td>
                <td style={{ fontSize: 12 }}><ItensDaCompra venda={v} /></td>
                <td><span className={classeDoPagamento(v.formaPagamento)}>{v.formaPagamento}</span></td>
                {mostrarCarteira && (
                  <td style={{ textAlign: 'right', fontWeight: naCarteira(v) ? 600 : undefined, color: naCarteira(v) ? 'var(--red)' : undefined }}>
                    {naCarteira(v) ? fmt(v.valorCarteira ?? 0) : <span className="cli-vazio">—</span>}
                  </td>
                )}
                <td style={{ fontWeight: 500, color: 'var(--green)' }}>{fmt(v.totalFinal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cli-hist-mobile">
        {compras.map(v => (
          <div key={v.id} className={naCarteira(v) ? 'cli-hist-card cli-hist-carteira' : 'cli-hist-card'}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{new Date(v.criadaEm).toLocaleDateString('pt-BR')}</span>
              <span style={{ fontWeight: 600, color: 'var(--green)' }}>{fmt(v.totalFinal)}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}><ItensDaCompra venda={v} /></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              {mostrarCarteira && naCarteira(v)
                ? <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--red)' }}>👛 Na carteira: {fmt(v.valorCarteira ?? 0)}</span>
                : <span />}
              <span className={classeDoPagamento(v.formaPagamento)}>{v.formaPagamento}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
