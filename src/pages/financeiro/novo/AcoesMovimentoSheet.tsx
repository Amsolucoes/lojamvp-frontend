import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import {
  ehEditavel, erroDaEdicao, formDaEdicao, motivoNaoEditavel, montarEdicao, ROTULO_ESCOPO, subtituloDaEdicao, temSerie, urlDeAvisar, urlDeBaixa, urlDeExclusao, type EscopoAcao, type FormEdicao,
} from '../../../utils/acoesMovimento';
import { CampoTagsNovo } from './CampoTagsNovo';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';
import { diasDeAtraso, situacaoDe, type Movimento } from '../../../utils/movimentosNovo';
import { dataLocalISO } from '../../../utils/data';
import { CampoDataNovo } from './CampoDataNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Conta { id: string; nome: string; ativa: boolean }
interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
type Passo = 'detalhe' | 'editar' | 'excluir';
interface Props { movimento: Movimento; onFechar: () => void; onMudou: () => void; onPagarComAjustes?: (m: Movimento) => void; passoInicial?: Passo }

// Janela de um movimento da lista: ver, dar baixa (pagar/receber ou desfazer), editar e excluir.
export function AcoesMovimentoSheet({ movimento: m, onFechar, onMudou, onPagarComAjustes, passoInicial }: Props) {
  const { sucesso, erro } = useToast();
  const [passo, setPasso] = useState<Passo>(() => passoInicial ?? (ehEditavel(m) ? 'editar' : 'detalhe'));
  const [escopo, setEscopo] = useState<EscopoAcao>('unica');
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

  async function salvar() {
    const msg = erroDaEdicao(form, m.tipo);
    if (msg) { setAviso(msg); return; }
    const { url, corpo } = montarEdicao(m, form, serie ? escopo : 'unica');
    setTrabalhando(true);
    try {
      await api.put(url, corpo);
      const mudouBaixa = form.pago !== m.pago;
      if (mudouBaixa) await api.post(urlDeBaixa(m), { pago: form.pago });
      else if (!form.pago && form.avisar !== (m.avisar ?? false)) await api.patch(urlDeAvisar(m), { avisar: form.avisar });
      sucesso(!mudouBaixa ? 'Alterações salvas.' : !form.pago ? 'Baixa desfeita.' : receita ? 'Recebimento registrado!' : 'Pagamento registrado!');
      onMudou();
    } catch (e) { erro((e as Error).message || 'Não foi possível concluir.'); }
    finally { setTrabalhando(false); }
  }
  const excluir = (escopo: 'unica' | 'todas') => executar(() => api.delete(urlDeExclusao(m, escopo)), 'Lançamento excluído.');
  function mudar<K extends keyof FormEdicao>(campo: K, valor: FormEdicao[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  const titulo = passo === 'editar' ? 'Editar' : passo === 'excluir' ? 'Excluir' : receita ? 'Receita' : 'Despesa';
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`${titulo}: ${m.descricao}`} style={{ maxWidth: 440 }}>
        {passo !== 'editar' && (
          <div className="modal-header">
            <h2 style={{ fontSize: 16, fontWeight: 600 }}>{titulo}</h2>
            <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
          </div>
        )}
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
              {motivo && <p className="fn-fatura-info">{motivo}</p>}
            </>
          )}

          {passo === 'editar' && (
            <div className="fn-form-p">
              <h2 className="fn-form-titulo">Editar lançamento</h2>
              <p className="fn-form-sub">{subtituloDaEdicao(m, hoje)}</p>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ed-desc">Descrição</label>
                <input id="fn-ed-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} />
              </div>
              <div className="fn-dois">
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-ed-valor">{m.modo === 'parcelada' ? 'Valor da parcela' : 'Valor (R$)'}</label>
                  <CampoValorCalculadora id="fn-ed-valor" value={form.valor} onChange={v => mudar('valor', v)} />
                </div>
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-ed-data">Data</label>
                  <CampoDataNovo id="fn-ed-data" value={form.data} onChange={v => mudar('data', v)} />
                </div>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ed-conta">Conta</label>
                <select id="fn-ed-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
                  <option value="">Escolha…</option>
                  {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ed-cat">Categoria{receita ? ' (opcional)' : ''}</label>
                <select id="fn-ed-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
                  <option value="">{receita ? 'Sem categoria' : 'Escolha…'}</option>
                  {categoriasDoTipo(categorias, receita ? 'receber' : 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
                </select>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ed-obs">Observação <span>(opcional)</span></label>
                <textarea id="fn-ed-obs" rows={2} maxLength={200} placeholder="Ex.: combinado por WhatsApp, nota fiscal 1234" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
              </div>
              <CampoTagsNovo value={form.tags} onChange={t => mudar('tags', t)} />
              <div className="fn-campo">
                <span className="fn-campo-rotulo" id="fn-ed-sit">Situação</span>
                <div className="fn-seg fn-seg-sit" role="group" aria-labelledby="fn-ed-sit">
                  <button type="button" aria-pressed={form.pago} className={form.pago ? 'on' : ''} onClick={() => mudar('pago', true)}>Já aconteceu</button>
                  <button type="button" aria-pressed={!form.pago} className={!form.pago ? 'on' : ''} onClick={() => mudar('pago', false)}>Previsto</button>
                </div>
              </div>
              {!form.pago && (
                <label className="fn-check fn-check-caixa">
                  <input type="checkbox" checked={form.avisar} onChange={e => mudar('avisar', e.target.checked)} />
                  Avisar por e-mail
                </label>
              )}
              {!m.pago && !form.pago && !receita && onPagarComAjustes && (
                <button type="button" className="fn-editar-link fn-link-linha" onClick={() => onPagarComAjustes(m)}>Pagar com juros, multa ou desconto</button>
              )}
              {serie && (
                <div className="fn-campo">
                  <span className="fn-campo-rotulo" id="fn-ed-escopo">Aplicar a</span>
                  <div className="fn-seg" role="group" aria-labelledby="fn-ed-escopo">
                    {(Object.keys(ROTULO_ESCOPO) as EscopoAcao[]).map(e => (
                      <button key={e} type="button" aria-pressed={escopo === e} className={escopo === e ? 'on' : ''} onClick={() => setEscopo(e)}>{ROTULO_ESCOPO[e]}</button>
                    ))}
                  </div>
                </div>
              )}
              {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
              <div className="fn-acoes">
                <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
                <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => void salvar()}>{trabalhando ? 'Salvando…' : 'Salvar alterações'}</button>
              </div>
              <button type="button" className="fn-perigo" onClick={() => setPasso('excluir')}>Excluir lançamento</button>
            </div>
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
              <button type="button" className="btn-ghost" onClick={() => (passoInicial === 'excluir' ? onFechar() : setPasso(ehEditavel(m) ? 'editar' : 'detalhe'))}>Cancelar</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
