import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BandeiraBadge } from '../../../utils/bandeiras';
import { mesDeHoje } from '../../../utils/faturaInicial';
import {
  linhasDaFatura, podePagarFatura, rotuloStatusFatura, vencimentoCurto,
  type CartaoNovo, type FaturaNova, type LinhaFatura, type ModoPagamento, type ReferenciasFatura,
} from '../../../utils/cartoesNovo';
import { AdiantarFaturaSheet } from './AdiantarFaturaSheet';
import { PagarFaturaSheet } from './PagarFaturaSheet';
import { AcoesCompraCartaoSheet } from './AcoesCompraCartaoSheet';
import { CartaoFormSheet } from './CartaoFormSheet';
import { CompraCartaoSheet } from './CompraCartaoSheet';
import { compraEditavel } from '../../../utils/comprasCartaoNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

interface ContaSimples { id: string; nome: string; ativa: boolean }
interface Props { cartao: CartaoNovo; mes: number; ano: number; onVoltar: () => void; onCartaoMudou: () => void }

// Fatura de um cartão no mês do topo: total, situação, compras e pagar/desfazer.
export function FaturaCartaoNovo({ cartao, mes, ano, onVoltar, onCartaoMudou }: Props) {
  const { sucesso, erro } = useToast();
  const [fatura, setFatura] = useState<FaturaNova | null>(null);
  const [refs, setRefs] = useState<ReferenciasFatura | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [contas, setContas] = useState<ContaSimples[]>([]);
  const [pagando, setPagando] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const [adiantando, setAdiantando] = useState(false);
  const [lancando, setLancando] = useState(false);
  const [editandoCartao, setEditandoCartao] = useState(false);
  const [compraAberta, setCompraAberta] = useState<LinhaFatura | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try {
      setFatura(await api.get<FaturaNova>(`/api/financeiro/cartoes/${cartao.id}/fatura?ano=${ano}&mes=${mes + 1}`));
    } catch { setFatura(null); setFalhou(true); }
  }, [cartao.id, ano, mes]);

  // Ao trocar de mês a fatura antiga fica na tela até a nova chegar: o valor "conta" até o novo total.
  useEffect(() => { void carregar(); }, [carregar]);

  useEffect(() => {
    let vivo = true;
    api.get<ReferenciasFatura>(`/api/financeiro/cartoes/${cartao.id}/faturas-referencia`).then(r => { if (vivo) setRefs(r); }).catch(() => { /* usa o mês de hoje */ });
    api.get<ContaSimples[]>('/api/financeiro/contas').then(c => { if (vivo) setContas(c.filter(x => x.ativa)); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, [cartao.id]);

  async function enviar(corpo: Record<string, unknown>, ok: string) {
    setSalvando(true);
    try {
      await api.post(`/api/financeiro/cartoes/${cartao.id}/fatura/pagamento?ano=${ano}&mes=${mes + 1}`, corpo);
      sucesso(ok);
      setPagando(false); setDesfazendo(false);
      await carregar();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível atualizar a fatura.');
    } finally { setSalvando(false); }
  }
  const OK_PAGAMENTO: Record<ModoPagamento, string> = { total: 'Fatura paga!', parcial: 'Pagamento parcial registrado!', parcelado: 'Fatura parcelada!' };

  async function adiantar(corpo: Record<string, unknown>) {
    setSalvando(true);
    try {
      await api.post(`/api/financeiro/cartoes/${cartao.id}/fatura/antecipado?ano=${ano}&mes=${mes + 1}`, corpo);
      sucesso('Pagamento antecipado registrado!');
      setAdiantando(false);
      await carregar();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível adiantar.');
    } finally { setSalvando(false); }
  }

  async function excluirAdiantamento(id: string) {
    setSalvando(true);
    try {
      await api.delete(`/api/financeiro/cartoes/fatura/antecipado/${id}`);
      sucesso('Adiantamento removido.');
      await carregar();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível remover.');
    } finally { setSalvando(false); }
  }

  const liberada = podePagarFatura(ano, mes + 1, refs, mesDeHoje());
  const linhas = fatura ? linhasDaFatura(fatura) : [];
  const aPagar = fatura ? (fatura.restante ?? fatura.total) : 0;

  return (
    <div className="fn-fatura">
      <button type="button" className="fn-voltar" onClick={onVoltar}><ChevronLeft size={16} /> Cartões</button>
      <div className="fn-fatura-nome">
        <BandeiraBadge bandeira={cartao.bandeira} tamanho={24} />{cartao.nome}
        <button type="button" className="btn-ghost fn-editar-cartao" aria-label="Editar cartão" onClick={() => setEditandoCartao(true)}><Pencil size={15} /></button>
      </div>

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
            {fatura.total > 0 && (fatura.status === 'pendente' || fatura.status === 'parcial') && (
              <button type="button" className="btn-secondary" onClick={() => setAdiantando(true)}>Adiantar pagamento</button>
            )}
          </section>
          {(fatura.antecipados ?? []).length > 0 && (
            <>
              <div className="fn-secao">Adiantados</div>
              {(fatura.antecipados ?? []).map(a => (
                <div key={a.id} className="card fn-mov fn-mov-receita">
                  <div className="fn-mov-texto">
                    <strong>{fmt(a.valor)}</strong>
                    <small>{dataCurta(a.data)}{a.observacao ? ` · ${a.observacao}` : ''}</small>
                  </div>
                  <button type="button" className="btn-ghost fn-excluir" aria-label={`Remover adiantamento de ${fmt(a.valor)}`} disabled={salvando} onClick={() => void excluirAdiantamento(a.id)}><Trash2 size={16} /></button>
                </div>
              ))}
            </>
          )}

          <div className="fn-secao fn-secao-linha">
            <span>Compras</span>
            <button type="button" className="btn-secondary fn-lancar-compra" onClick={() => setLancando(true)}><Plus size={14} /> Lançar compra</button>
          </div>
          {linhas.length === 0 ? (
            <p className="fn-vazio">Nenhuma compra nesta fatura.</p>
          ) : (
            linhas.map(l => {
              const conteudo = (
                <>
                  <div className="fn-mov-texto">
                    <strong>{l.descricao}{l.parcela ? ` (${l.parcela})` : ''}</strong>
                    <small>{dataCurta(l.data)} · {l.juros ? 'Juros do rotativo' : l.categoria ?? 'Sem categoria'}</small>
                    {l.observacao && <small className="fn-obs">{l.observacao}</small>}
                  </div>
                  <div className="fn-mov-valor"><strong>{fmt(l.valor)}</strong></div>
                </>
              );
              return compraEditavel(l)
                ? <button key={`${l.id}-${l.data}`} type="button" className="card fn-mov fn-mov-despesa" onClick={() => setCompraAberta(l)}>{conteudo}</button>
                : <div key={`${l.id}-${l.data}`} className="card fn-mov fn-mov-despesa">{conteudo}</div>;
            })
          )}
        </>
      )}

      {pagando && fatura && (
        <PagarFaturaSheet restante={aPagar} contaInicial={cartao.contaBancariaId ?? ''} contas={contas} salvando={salvando}
          onConfirmar={(corpo, modo) => void enviar(corpo, OK_PAGAMENTO[modo])} onFechar={() => setPagando(false)} />
      )}
      {adiantando && fatura && (
        <AdiantarFaturaSheet restante={aPagar} contaInicial={cartao.contaBancariaId ?? ''} contas={contas} salvando={salvando}
          onConfirmar={corpo => void adiantar(corpo)} onFechar={() => setAdiantando(false)} />
      )}

      {lancando && <CompraCartaoSheet cartaoId={cartao.id} cartaoNome={cartao.nome} onFechar={() => setLancando(false)} onCriada={() => { setLancando(false); void carregar(); }} />}
      {compraAberta && <AcoesCompraCartaoSheet compra={compraAberta} onFechar={() => setCompraAberta(null)} onMudou={() => { setCompraAberta(null); void carregar(); }} />}
      {editandoCartao && <CartaoFormSheet cartao={cartao} onFechar={() => setEditandoCartao(false)} onSalvo={() => { setEditandoCartao(false); onCartaoMudou(); }} />}

      {desfazendo && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setDesfazendo(false); }}>
          <div className="modal" role="dialog" aria-label="Desfazer pagamento" style={{ maxWidth: 380 }}>
            <div className="modal-body">
              <p style={{ margin: '0 0 16px' }}>Desfazer o pagamento desta fatura? O valor volta para a conta.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setDesfazendo(false)}>Cancelar</button>
                <button type="button" className="btn-primary" style={{ flex: 1 }} disabled={salvando} onClick={() => void enviar({ modo: 'desfazer' }, 'Pagamento desfeito.')}>Desfazer</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
