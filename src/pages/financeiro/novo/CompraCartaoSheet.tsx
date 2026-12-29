import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import { erroDaCompra, formCompraVazio, montarCompra, ROTULO_REPETICAO_COMPRA, type FormCompra, type RepeticaoCompra } from '../../../utils/comprasCartaoNovo';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';

interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
interface Props { cartaoId: string; cartaoNome: string; onFechar: () => void; onCriada: () => void }

// Janela de lançar uma compra no cartão: única, parcelada ou fixa (todo mês).
export function CompraCartaoSheet({ cartaoId, cartaoNome, onFechar, onCriada }: Props) {
  const { sucesso, erro } = useToast();
  const hoje = dataLocalISO();
  const [form, setForm] = useState<FormCompra>(() => formCompraVazio(hoje));
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, []);

  function mudar<K extends keyof FormCompra>(campo: K, valor: FormCompra[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDaCompra(form);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      const { url, corpo } = montarCompra(cartaoId, form);
      await api.post(url, corpo);
      sucesso('Compra lançada!');
      onCriada();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível lançar.');
    } finally { setSalvando(false); }
  }

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Lançar compra" style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Lançar compra — {cartaoNome}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <div className="fn-abas" role="tablist" aria-label="Repetição da compra">
            {(Object.keys(ROTULO_REPETICAO_COMPRA) as RepeticaoCompra[]).map(r => (
              <button key={r} type="button" role="tab" aria-selected={form.modo === r} className={`fn-aba${form.modo === r ? ' on' : ''}`} onClick={() => mudar('modo', r)}>{ROTULO_REPETICAO_COMPRA[r]}</button>
            ))}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cp-valor">{form.modo === 'parcelada' ? 'Valor de cada parcela' : 'Valor'}</label>
            <CampoValorCalculadora id="fn-cp-valor" value={form.valor} onChange={v => mudar('valor', v)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cp-desc">Descrição</label>
            <input id="fn-cp-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} placeholder="Ex.: mercado" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cp-cat">Categoria</label>
            <select id="fn-cp-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
              <option value="">Escolha…</option>
              {categoriasDoTipo(categorias, 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cp-data">{form.modo === 'fixa' ? 'Dia da compra (vale o dia desta data)' : 'Data da compra'}</label>
            <input id="fn-cp-data" type="date" value={form.data} onChange={e => mudar('data', e.target.value)} />
          </div>
          {form.modo === 'parcelada' && (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-cp-parc">Quantas parcelas</label>
              <input id="fn-cp-parc" type="number" min={2} max={60} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
            </div>
          )}
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cp-obs">Observação (opcional)</label>
            <input id="fn-cp-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Lançar'}</button>
        </div>
      </div>
    </div>
  );
}
