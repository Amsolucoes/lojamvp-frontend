import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import {
  categoriasDoTipo, erroDoLancamento, formVazio, montarEnvio, ROTULO_REPETICAO, type FormLancamento, type RepeticaoLancamento, type TipoLancamento,
} from '../../../utils/lancamentoNovo';
import { FORMAS_PAGAMENTO } from '../SeletorFormaPagamento';
import { TransferirEntreContasModal } from '../TransferirEntreContasModal';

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
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Novo lançamento" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Novo lançamento</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <div className="fn-abas" role="tablist" aria-label="Tipo do lançamento">
            <button type="button" role="tab" aria-selected={pagar} className={`fn-aba fn-aba-despesas${pagar ? ' on' : ''}`} onClick={() => mudarTipo('pagar')}>Despesa</button>
            <button type="button" role="tab" aria-selected={!pagar} className={`fn-aba fn-aba-receitas${!pagar ? ' on' : ''}`} onClick={() => mudarTipo('receber')}>Receita</button>
            <button type="button" role="tab" aria-selected={false} className="fn-aba" onClick={() => setTransferindo(true)}>Transferência</button>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="fn-lanc-valor">{form.repeticao === 'parcelada' ? 'Valor de cada parcela' : 'Valor'}</label>
            <CampoValorCalculadora id="fn-lanc-valor" value={form.valor} onChange={v => mudar('valor', v)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-lanc-desc">Descrição</label>
            <input id="fn-lanc-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} placeholder={pagar ? 'Ex.: conta de luz' : 'Ex.: venda do dia'} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-lanc-cat">Categoria{pagar ? '' : ' (opcional)'}</label>
            <select id="fn-lanc-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
              <option value="">{pagar ? 'Escolha…' : 'Sem categoria'}</option>
              {doTipo.map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-lanc-conta">Conta</label>
            <select id="fn-lanc-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              {contas.length === 0 && <option value="">Nenhuma conta cadastrada</option>}
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>

          <div className="fn-abas" role="tablist" aria-label="Repetição">
            {(Object.keys(ROTULO_REPETICAO) as RepeticaoLancamento[]).map(r => (
              <button key={r} type="button" role="tab" aria-selected={form.repeticao === r} className={`fn-aba${form.repeticao === r ? ' on' : ''}`}
                onClick={() => mudar('repeticao', r)}>{ROTULO_REPETICAO[r]}</button>
            ))}
          </div>
          {form.repeticao === 'fixa' ? (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-lanc-dia">Dia do vencimento</label>
              <input id="fn-lanc-dia" type="number" min={1} max={31} value={form.diaVencimento || ''} onChange={e => mudar('diaVencimento', Number(e.target.value))} />
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-lanc-data">{form.repeticao === 'parcelada' ? 'Vencimento da 1ª parcela' : 'Data'}</label>
              <input id="fn-lanc-data" type="date" value={form.data} onChange={e => mudar('data', e.target.value)} />
            </div>
          )}
          {form.repeticao === 'parcelada' && (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-lanc-parc">Quantas parcelas</label>
              <input id="fn-lanc-parc" type="number" min={2} max={120} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
            </div>
          )}

          <label className="fn-check">
            <input type="checkbox" checked={form.jaPago} onChange={e => mudar('jaPago', e.target.checked)} />
            {pagar ? 'Já está paga' : 'Já foi recebida'}
          </label>
          {form.jaPago && (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-lanc-forma">Forma de pagamento (opcional)</label>
              <select id="fn-lanc-forma" value={form.formaPagamento} onChange={e => mudar('formaPagamento', e.target.value)}>
                <option value="">Não informar</option>
                {FORMAS_PAGAMENTO.map(f => <option key={f.v} value={f.v}>{f.t}</option>)}
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="fn-lanc-obs">Observação (opcional)</label>
            <input id="fn-lanc-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
          </div>

          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" style={{ width: '100%' }} disabled={salvando} onClick={() => void salvar()}>
            {salvando ? 'Salvando…' : 'Lançar'}
          </button>
        </div>
      </div>
    </div>
  );
}
