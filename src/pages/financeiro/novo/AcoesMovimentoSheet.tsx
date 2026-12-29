import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import {
  erroDaEdicao, formDaEdicao, motivoNaoEditavel, montarEdicao, ROTULO_ESCOPO, temSerie, urlDeBaixa, urlDeExclusao, type EscopoAcao, type FormEdicao,
} from '../../../utils/acoesMovimento';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';
import { diasDeAtraso, situacaoDe, type Movimento } from '../../../utils/movimentosNovo';
import { dataLocalISO } from '../../../utils/data';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Conta { id: string; nome: string; ativa: boolean }
interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
type Passo = 'detalhe' | 'editar' | 'excluir';
interface Props { movimento: Movimento; onFechar: () => void; onMudou: () => void; onPagarComAjustes?: (m: Movimento) => void }

// Janela de um movimento da lista: ver, dar baixa (pagar/receber ou desfazer), editar e excluir.
export function AcoesMovimentoSheet({ movimento: m, onFechar, onMudou, onPagarComAjustes }: Props) {
  const { sucesso, erro } = useToast();
  const [passo, setPasso] = useState<Passo>('detalhe');
  const [form, setForm] = useState<FormEdicao>(() => formDaEdicao(m));
  const [contas, setContas] = useState<Conta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [trabalhando, setTrabalhando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const hoje = dataLocalISO();
  const situacao = situacaoDe(m, hoje);
  const receita = m.tipo === 'receita';
  const motivo = motivoNaoEditavel(m);
  const serie = temSerie(m);

  useEffect(() => {
    if (passo !== 'editar' || contas.length > 0) return;
    let vivo = true;
    api.get<Conta[]>('/api/financeiro/contas').then(c => { if (vivo) setContas(c.filter(x => x.ativa)); }).catch(() => { /* sem lista */ });
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, [passo, contas.length]);

  async function executar(acao: () => Promise<unknown>, ok: string) {
    setTrabalhando(true);
    try { await acao(); sucesso(ok); onMudou(); }
    catch (e) { erro((e as Error).message || 'Não foi possível concluir.'); }
    finally { setTrabalhando(false); }
  }

  const darBaixa = () => executar(() => api.post(urlDeBaixa(m), { pago: !m.pago }),
    m.pago ? 'Baixa desfeita.' : receita ? 'Recebimento registrado!' : 'Pagamento registrado!');

  function salvar(escopo: EscopoAcao) {
    const msg = erroDaEdicao(form, m.tipo);
    if (msg) { setAviso(msg); return; }
    const { url, corpo } = montarEdicao(m, form, escopo);
    void executar(() => api.put(url, corpo), 'Alterações salvas.');
  }
  const excluir = (escopo: 'unica' | 'todas') => executar(() => api.delete(urlDeExclusao(m, escopo)), 'Lançamento excluído.');
  function mudar<K extends keyof FormEdicao>(campo: K, valor: FormEdicao[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  const titulo = passo === 'editar' ? 'Editar' : passo === 'excluir' ? 'Excluir' : receita ? 'Receita' : 'Despesa';
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`${titulo}: ${m.descricao}`} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{titulo}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          {passo === 'detalhe' && (
            <>
              <div className="fn-acao-resumo">
                <strong>{m.descricao}{m.parcela ? ` (${m.parcela})` : ''}</strong>
                <span style={{ color: receita ? 'var(--green)' : 'var(--red)', fontSize: 22, fontWeight: 800 }}>{fmt(m.valor)}</span>
                <small>{m.categoria ?? 'Sem categoria'} · {dataBr(m.data)}</small>
                {m.observacao && <small className="fn-obs">{m.observacao}</small>}
                <span className={`fn-selo fn-selo-${situacao}`}>
                  {situacao === 'pago' ? (receita ? 'Recebido' : 'Pago') : situacao === 'atrasado' ? `Atrasado ${diasDeAtraso(m, hoje)}d` : situacao === 'hoje' ? 'Vence hoje' : 'A vencer'}
                </span>
              </div>
              {motivo ? <p className="fn-fatura-info">{motivo}</p> : (
                <>
                  <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => void darBaixa()}>
                    {m.pago ? 'Desfazer baixa' : receita ? 'Marcar como recebido' : 'Marcar como pago'}
                  </button>
                  {!m.pago && !receita && onPagarComAjustes && (
                    <button type="button" className="btn-secondary" onClick={() => onPagarComAjustes(m)}>Pagar com juros, multa ou desconto</button>
                  )}
                  <button type="button" className="btn-secondary" onClick={() => setPasso('editar')}>Editar</button>
                  <button type="button" className="btn-ghost fn-excluir" onClick={() => setPasso('excluir')}>Excluir</button>
                </>
              )}
            </>
          )}

          {passo === 'editar' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-valor">{m.modo === 'parcelada' ? 'Valor da parcela' : 'Valor'}</label>
                <CampoValorCalculadora id="fn-ed-valor" value={form.valor} onChange={v => mudar('valor', v)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-desc">Descrição</label>
                <input id="fn-ed-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-cat">Categoria{receita ? ' (opcional)' : ''}</label>
                <select id="fn-ed-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
                  <option value="">{receita ? 'Sem categoria' : 'Escolha…'}</option>
                  {categoriasDoTipo(categorias, receita ? 'receber' : 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-conta">Conta</label>
                <select id="fn-ed-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
                  <option value="">Escolha…</option>
                  {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-data">Data</label>
                <input id="fn-ed-data" type="date" value={form.data} onChange={e => mudar('data', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ed-obs">Observação (opcional)</label>
                <input id="fn-ed-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
              </div>
              {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
              {serie ? (
                <>
                  <p className="fn-fatura-info">Esta conta se repete. A mudança vale para:</p>
                  {(Object.keys(ROTULO_ESCOPO) as EscopoAcao[]).map(e => (
                    <button key={e} type="button" className={e === 'unica' ? 'btn-primary' : 'btn-secondary'} disabled={trabalhando} onClick={() => salvar(e)}>{ROTULO_ESCOPO[e]}</button>
                  ))}
                </>
              ) : (
                <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => salvar('unica')}>{trabalhando ? 'Salvando…' : 'Salvar'}</button>
              )}
              <button type="button" className="btn-ghost" onClick={() => { setPasso('detalhe'); setAviso(null); }}>Voltar</button>
            </>
          )}

          {passo === 'excluir' && (
            <>
              <p>Excluir “{m.descricao}”? Não dá para desfazer.</p>
              {serie ? (
                <>
                  <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('unica')}>Só esta</button>
                  <button type="button" className="btn-secondary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('todas')}>Todas as parcelas</button>
                </>
              ) : (
                <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('unica')}>Excluir</button>
              )}
              <button type="button" className="btn-ghost" onClick={() => setPasso('detalhe')}>Cancelar</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
