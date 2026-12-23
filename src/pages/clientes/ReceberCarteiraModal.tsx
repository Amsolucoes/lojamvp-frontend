import { useState } from 'react';
import { InputMoeda } from '../../components/InputMoeda';
import {
  CompraEmAberto, PedidoRecebimento, alternarMarcada, fmtDataCarteira, fmtMoeda, hojeISO,
  montarPedidoRecebimento, somaEmAbertoMarcadas, validarRecebimento, valorSugerido,
} from '../../utils/carteiraReceber';

export const FORMAS_RECEBIMENTO = [
  { value: 'pix', label: 'Pix' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'credito', label: 'Cartão de crédito' },
  { value: 'debito', label: 'Cartão de débito' },
];

interface Props {
  nomeCliente: string;
  saldo: number;
  emAberto: CompraEmAberto[];
  temContas: boolean;
  contas: { id: string; nome: string }[];
  salvando: boolean;
  onConfirmar: (pedido: PedidoRecebimento) => void;
  onCancelar: () => void;
}

// Modal "Receber pagamento": o dono pode marcar quais compras em aberto o cliente está pagando.
// Marcou compras → o valor sugerido é o que falta nelas (dá para diminuir). Não marcou nada → valor livre, mais antigas primeiro.
export function ReceberCarteiraModal({ nomeCliente, saldo, emAberto, temContas, contas, salvando, onConfirmar, onCancelar }: Readonly<Props>) {
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [valor, setValor] = useState(saldo);
  const [forma, setForma] = useState('pix');
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState('');
  const [contaId, setContaId] = useState('');

  const erro = validarRecebimento({ valor, saldo, emAberto, marcadas });
  const faltaNasMarcadas = somaEmAbertoMarcadas(emAberto, marcadas);
  const qtdMarcadas = emAberto.filter(c => marcadas.includes(c.vendaId)).length;

  function mudarMarcadas(novas: string[]) {
    setMarcadas(novas);
    setValor(valorSugerido(saldo, emAberto, novas));
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onCancelar()}>
      <div className="modal" style={{ maxWidth: 440, maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Receber pagamento</h2>
        </div>
        <div className="modal-body" style={{ overflowY: 'auto' }}>
          <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
            {nomeCliente} deve <strong>{fmtMoeda(saldo)}</strong>. Pode receber o valor todo ou só uma parte.
          </p>

          {emAberto.length > 0 && (
            <div className="form-group" style={{ marginBottom: 12 }}>
              <label className="form-label">Quais compras estão sendo pagas? (opcional)</label>
              <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 6 }}>
                Se não marcar nenhuma, o valor abate as compras mais antigas primeiro.
              </div>
              <div data-testid="lista-compras" style={{ maxHeight: 190, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                {emAberto.map(c => (
                  <label key={c.vendaId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', cursor: 'pointer', fontSize: 13, borderBottom: '1px solid var(--border)' }}>
                    <input type="checkbox" style={{ width: 18, height: 18, flexShrink: 0 }}
                      checked={marcadas.includes(c.vendaId)}
                      onChange={() => mudarMarcadas(alternarMarcada(marcadas, c.vendaId))} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {fmtDataCarteira(c.data)}
                      <span style={{ color: 'var(--text-3)' }}> · compra de {fmtMoeda(c.valor)}</span>
                    </span>
                    <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>falta {fmtMoeda(c.emAberto)}</span>
                  </label>
                ))}
              </div>
              {qtdMarcadas > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 6, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>{qtdMarcadas} marcada(s) · falta {fmtMoeda(faltaNasMarcadas)}</span>
                  <button type="button" className="btn-ghost" style={{ fontSize: 12, padding: '0 4px' }} onClick={() => mudarMarcadas([])}>limpar seleção</button>
                </div>
              )}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Valor recebido</label>
            <InputMoeda value={valor} onChange={setValor} placeholder="0,00" autoFocus />
            {erro && valor > 0 && <div role="alert" style={{ fontSize: 12, color: 'var(--red)', marginTop: 4 }}>{erro}</div>}
          </div>
          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label" htmlFor="receber-forma">Forma de pagamento</label>
            <select id="receber-forma" value={forma} onChange={e => setForma(e.target.value)}>
              {FORMAS_RECEBIMENTO.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label" htmlFor="receber-data">Data do recebimento</label>
            <input id="receber-data" type="date" value={data} max={hojeISO()} onChange={e => setData(e.target.value)} />
          </div>
          {temContas && contas.length > 0 && (
            <div className="form-group" style={{ marginTop: 12 }}>
              <label className="form-label" htmlFor="receber-conta">Conta bancária (opcional)</label>
              <select id="receber-conta" value={contaId} onChange={e => setContaId(e.target.value)}>
                <option value="">Não vincular a uma conta</option>
                {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
          )}
          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="form-label" htmlFor="receber-obs">Observação (opcional)</label>
            <input id="receber-obs" value={obs} maxLength={120} onChange={e => setObs(e.target.value)} placeholder="Ex.: acerto de novembro" />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 10 }}>
            O valor entra no caixa na data do recebimento.
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onCancelar}>Cancelar</button>
          <button className="btn-primary" disabled={salvando || erro !== null}
            onClick={() => onConfirmar(montarPedidoRecebimento({ valor, forma, data, obs, contaId, emAberto, marcadas }))}>
            {salvando ? 'Salvando...' : 'Confirmar recebimento'}
          </button>
        </div>
      </div>
    </div>
  );
}
