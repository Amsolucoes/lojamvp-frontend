import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BandeiraBadge } from '../../../utils/bandeiras';
import { dataLocalISO } from '../../../utils/data';
import { mesDeHoje } from '../../../utils/faturaInicial';
import {
  linhasDaFatura, podePagarFatura, rotuloStatusFatura, vencimentoCurto,
  type CartaoNovo, type FaturaNova, type ReferenciasFatura,
} from '../../../utils/cartoesNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

interface ContaSimples { id: string; nome: string; ativa: boolean }
interface Props { cartao: CartaoNovo; mes: number; ano: number; onVoltar: () => void }

// Fatura de um cartão no mês do topo: total, situação, compras e pagar/desfazer.
export function FaturaCartaoNovo({ cartao, mes, ano, onVoltar }: Props) {
  const { sucesso, erro } = useToast();
  const [fatura, setFatura] = useState<FaturaNova | null>(null);
  const [refs, setRefs] = useState<ReferenciasFatura | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [contas, setContas] = useState<ContaSimples[]>([]);
  const [pagando, setPagando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [contaId, setContaId] = useState(cartao.contaBancariaId ?? '');
  const [dataPag, setDataPag] = useState(dataLocalISO());
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try {
      setFatura(await api.get<FaturaNova>(`/api/financeiro/cartoes/${cartao.id}/fatura?ano=${ano}&mes=${mes + 1}`));
    } catch { setFatura(null); setFalhou(true); }
  }, [cartao.id, ano, mes]);

  useEffect(() => { setFatura(null); void carregar(); }, [carregar]);

  useEffect(() => {
    let vivo = true;
    api.get<ReferenciasFatura>(`/api/financeiro/cartoes/${cartao.id}/faturas-referencia`).then(r => { if (vivo) setRefs(r); }).catch(() => { /* usa o mês de hoje */ });
    api.get<ContaSimples[]>('/api/financeiro/contas').then(c => { if (vivo) setContas(c.filter(x => x.ativa)); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, [cartao.id]);

  async function enviar(modo: 'total' | 'desfazer') {
    setSalvando(true);
    try {
      const corpo = modo === 'total'
        ? { modo, contaBancariaId: contaId || null, dataPagamento: dataPag, naoAfetaSaldo: !contaId }
        : { modo };
      await api.post(`/api/financeiro/cartoes/${cartao.id}/fatura/pagamento?ano=${ano}&mes=${mes + 1}`, corpo);
      sucesso(modo === 'total' ? 'Fatura paga!' : 'Pagamento desfeito.');
      setPagando(false); setDesfazendo(false);
      await carregar();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível atualizar a fatura.');
    } finally { setSalvando(false); }
  }

  const liberada = podePagarFatura(ano, mes + 1, refs, mesDeHoje());
  const linhas = fatura ? linhasDaFatura(fatura) : [];
  const aPagar = fatura ? (fatura.restante ?? fatura.total) : 0;

  return (
    <div className="fn-fatura">
      <button type="button" className="fn-voltar" onClick={onVoltar}><ChevronLeft size={16} /> Cartões</button>
      <div className="fn-fatura-nome"><BandeiraBadge bandeira={cartao.bandeira} tamanho={24} />{cartao.nome}</div>

      {falhou ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar a fatura deste mês.</p>
      ) : fatura === null ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : (
        <>
          <section className="card fn-hero" aria-label="Fatura do mês">
            <div className="fn-rotulo">Fatura{fatura.vencimento ? ` · vence ${vencimentoCurto(fatura.vencimento)}` : ''}</div>
            <div className="fn-saldo"><NumeroAnimado valor={fatura.total} /></div>
            <span className={`fn-selo-fatura fn-fatura-${fatura.status}`}>{rotuloStatusFatura(fatura.status)}</span>
            {(fatura.totalAntecipado ?? 0) > 0 && fatura.status !== 'pago' && (
              <div className="fn-fatura-info">Já adiantado {fmt(fatura.totalAntecipado ?? 0)} · falta {fmt(aPagar)}</div>
            )}
            {fatura.total > 0 && fatura.status === 'pago' && (
              <button type="button" className="btn-secondary" onClick={() => setDesfazendo(true)}>Desfazer pagamento</button>
            )}
            {fatura.total > 0 && fatura.status === 'pendente' && (liberada
              ? <button type="button" className="btn-primary" onClick={() => setPagando(true)}>Pagar fatura</button>
              : <p className="fn-fatura-info">Esta fatura ainda está aberta: só dá para pagar depois que fechar.</p>)}
          </section>

          <div className="fn-secao">Compras</div>
          {linhas.length === 0 ? (
            <p className="fn-vazio">Nenhuma compra nesta fatura.</p>
          ) : (
            linhas.map(l => (
              <div key={`${l.id}-${l.data}`} className="card fn-mov fn-mov-despesa">
                <div className="fn-mov-texto">
                  <strong>{l.descricao}{l.parcela ? ` (${l.parcela})` : ''}</strong>
                  <small>{dataCurta(l.data)} · {l.juros ? 'Juros do rotativo' : l.categoria ?? 'Sem categoria'}</small>
                  {l.observacao && <small className="fn-obs">{l.observacao}</small>}
                </div>
                <div className="fn-mov-valor"><strong>{fmt(l.valor)}</strong></div>
              </div>
            ))
          )}
        </>
      )}

      {pagando && fatura && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setPagando(false); }}>
          <div className="modal" role="dialog" aria-label="Pagar fatura" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Pagar fatura — {fmt(aPagar)}</h2>
              <button type="button" className="btn-ghost" aria-label="Fechar" onClick={() => setPagando(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label" htmlFor="fn-conta-pagar">Pagar com a conta</label>
                <select id="fn-conta-pagar" value={contaId} onChange={e => setContaId(e.target.value)}>
                  <option value="">Nenhuma (não afeta saldo de conta)</option>
                  {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label" htmlFor="fn-data-pagar">Data do pagamento</label>
                <input id="fn-data-pagar" type="date" max={dataLocalISO()} value={dataPag} onChange={e => setDataPag(e.target.value)} />
              </div>
              <p className="fn-fatura-info">Pagamento parcial e parcelamento chegam na próxima etapa.</p>
              <button type="button" className="btn-primary" style={{ width: '100%' }} disabled={salvando || !dataPag} onClick={() => void enviar('total')}>
                {salvando ? 'Pagando…' : `Pagar ${fmt(aPagar)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {desfazendo && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setDesfazendo(false); }}>
          <div className="modal" role="dialog" aria-label="Desfazer pagamento" style={{ maxWidth: 380 }}>
            <div className="modal-body">
              <p style={{ margin: '0 0 16px' }}>Desfazer o pagamento desta fatura? O valor volta para a conta.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setDesfazendo(false)}>Cancelar</button>
                <button type="button" className="btn-primary" style={{ flex: 1 }} disabled={salvando} onClick={() => void enviar('desfazer')}>Desfazer</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
