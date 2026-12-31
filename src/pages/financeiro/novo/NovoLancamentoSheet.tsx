import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import {
  categoriasDoTipo, erroDoLancamento, formVazio, montarEnvio, ROTULO_REPETICAO, type FormLancamento, type RepeticaoLancamento, type TipoLancamento,
} from '../../../utils/lancamentoNovo';
import { CampoTagsNovo } from './CampoTagsNovo';
import { FORMAS_PAGAMENTO } from '../SeletorFormaPagamento';
import { TransferirEntreContasModal } from '../TransferirEntreContasModal';
import { CampoDataNovo } from './CampoDataNovo';

interface Conta { id: string; nome: string; saldoAtual: number; ativa: boolean }
interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
interface Props { tipoInicial: TipoLancamento; onFechar: () => void; onCriado: () => void }

// Janela de "novo lançamento": despesa ou receita, única, parcelada ou fixa, já paga ou não.
export function NovoLancamentoSheet({ tipoInicial, onFechar, onCriado }: Props) {
  const { sucesso, erro } = useToast();
  const hoje = dataLocalISO();
  const [contas, setContas] = useState<Conta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [form, setForm] = useState<FormLancamento>(() => formVazio(tipoInicial, '', hoje));
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [transferindo, setTransferindo] = useState(false);

  useEffect(() => {
    let vivo = true;
    api.get<Conta[]>('/api/financeiro/contas').then(c => {
      if (!vivo) return;
      const ativas = c.filter(x => x.ativa);
      setContas(ativas);
      setForm(f => (f.contaBancariaId || !ativas[0] ? f : { ...f, contaBancariaId: ativas[0].id }));
    }).catch(() => { /* sem contas: o aviso de salvar explica */ });
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem categorias */ });
    return () => { vivo = false; };
  }, []);

  function mudar<K extends keyof FormLancamento>(campo: K, valor: FormLancamento[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }
  function mudarTipo(tipo: TipoLancamento) { setForm(f => ({ ...f, tipo, categoriaId: '' })); setAviso(null); }

  async function salvar() {
    const msg = erroDoLancamento(form, hoje);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      const { url, corpo } = montarEnvio(form);
      await api.post(url, corpo);
      sucesso(form.tipo === 'pagar' ? 'Despesa lançada!' : 'Receita lançada!');
      onCriado();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível salvar.');
    } finally { setSalvando(false); }
  }

  if (transferindo) {
    return <TransferirEntreContasModal contas={contas} aoFechar={() => setTransferindo(false)} aoTransferir={onCriado} />;
  }

  const doTipo = categoriasDoTipo(categorias, form.tipo);
  const pagar = form.tipo === 'pagar';
  const previsto = !form.jaPago;
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className={`modal fn-tom fn-tom-${pagar ? 'pagar' : 'receber'}`} role="dialog" aria-label="Novo lançamento" style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          <h2 className="fn-form-titulo">Novo lançamento</h2>
          <div className="fn-seg" role="tablist" aria-label="Tipo do lançamento">
            <button type="button" role="tab" aria-selected={pagar} className={pagar ? 'on' : ''} onClick={() => mudarTipo('pagar')}>Despesa</button>
            <button type="button" role="tab" aria-selected={!pagar} className={!pagar ? 'on' : ''} onClick={() => mudarTipo('receber')}>Receita</button>
            <button type="button" role="tab" aria-selected={false} onClick={() => setTransferindo(true)}>Transferência</button>
          </div>

          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-lanc-desc">Descrição</label>
            <input id="fn-lanc-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} placeholder={pagar ? 'Ex.: Conta de luz' : 'Ex.: Venda do dia'} />
          </div>
          <div className="fn-dois">
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-lanc-valor">{form.repeticao === 'parcelada' ? 'Valor da parcela' : 'Valor (R$)'}</label>
              <CampoValorCalculadora id="fn-lanc-valor" value={form.valor} onChange={v => mudar('valor', v)} />
            </div>
            <div className="fn-campo">
              {form.repeticao === 'fixa' ? (
                <>
                  <label className="fn-campo-rotulo" htmlFor="fn-lanc-dia">Dia do vencimento</label>
                  <input id="fn-lanc-dia" type="number" min={1} max={31} value={form.diaVencimento || ''} onChange={e => mudar('diaVencimento', Number(e.target.value))} />
                </>
              ) : (
                <>
                  <label className="fn-campo-rotulo" htmlFor="fn-lanc-data">{form.repeticao === 'parcelada' ? '1º vencimento' : 'Data'}</label>
                  <CampoDataNovo id="fn-lanc-data" value={form.data} onChange={v => mudar('data', v)} />
                </>
              )}
            </div>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-lanc-conta">Conta</label>
            <select id="fn-lanc-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              {contas.length === 0 && <option value="">Nenhuma conta cadastrada</option>}
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-lanc-cat">Categoria{pagar ? '' : ' (opcional)'}</label>
            <select id="fn-lanc-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
              <option value="">{pagar ? 'Escolha…' : 'Sem categoria'}</option>
              {doTipo.map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-lanc-obs">Observação <span>(opcional)</span></label>
            <textarea id="fn-lanc-obs" rows={2} maxLength={200} placeholder="Ex.: combinado por WhatsApp, nota fiscal 1234" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
          </div>
          <CampoTagsNovo value={form.tags} onChange={t => mudar('tags', t)} />

          <div className="fn-campo">
            <span className="fn-campo-rotulo" id="fn-lanc-sit">Situação</span>
            <div className="fn-seg fn-seg-sit" role="group" aria-labelledby="fn-lanc-sit">
              <button type="button" aria-pressed={form.jaPago} className={form.jaPago ? 'on' : ''}
                onClick={() => setForm(f => ({ ...f, jaPago: true, repeticao: 'unica' }))}>Já aconteceu</button>
              <button type="button" aria-pressed={previsto} className={previsto ? 'on' : ''} onClick={() => mudar('jaPago', false)}>Previsto</button>
            </div>
          </div>
          {form.jaPago && (
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-lanc-forma">Forma de pagamento <span>(opcional)</span></label>
              <select id="fn-lanc-forma" value={form.formaPagamento} onChange={e => mudar('formaPagamento', e.target.value)}>
                <option value="">Não informar</option>
                {FORMAS_PAGAMENTO.map(f => <option key={f.v} value={f.v}>{f.t}</option>)}
              </select>
            </div>
          )}
          {previsto && (
            <>
              <div className="fn-campo">
                <span className="fn-campo-rotulo" id="fn-lanc-rep">Repetição</span>
                <div className="fn-seg" role="group" aria-labelledby="fn-lanc-rep">
                  {(Object.keys(ROTULO_REPETICAO) as RepeticaoLancamento[]).map(r => (
                    <button key={r} type="button" aria-pressed={form.repeticao === r} className={form.repeticao === r ? 'on' : ''}
                      onClick={() => mudar('repeticao', r)}>{ROTULO_REPETICAO[r]}</button>
                  ))}
                </div>
              </div>
              {form.repeticao === 'parcelada' && (
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-lanc-parc">Número de parcelas</label>
                  <input id="fn-lanc-parc" type="number" min={2} max={120} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
                </div>
              )}
              <label className="fn-check fn-check-caixa">
                <input type="checkbox" checked={form.avisar} onChange={e => mudar('avisar', e.target.checked)} />
                Avisar por e-mail
              </label>
            </>
          )}

          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <div className="fn-acoes">
            <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
