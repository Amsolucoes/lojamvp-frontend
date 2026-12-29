import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import type { LinhaFatura } from '../../../utils/cartoesNovo';
import {
  compraTemSerie, erroDaEdicaoCompra, formDaCompra, montarEdicaoCompra, rotulosEscopoCompra, urlExcluirCompra, type EscopoCompra, type FormEdicaoCompra,
} from '../../../utils/comprasCartaoNovo';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
type Passo = 'detalhe' | 'editar' | 'excluir';
interface Props { compra: LinhaFatura; onFechar: () => void; onMudou: () => void }

// Janela de uma compra da fatura: ver, editar e excluir (em compra parcelada ou fixa pergunta se vale só para esta).
export function AcoesCompraCartaoSheet({ compra, onFechar, onMudou }: Props) {
  const { sucesso, erro } = useToast();
  const [passo, setPasso] = useState<Passo>('detalhe');
  const [form, setForm] = useState<FormEdicaoCompra>(() => formDaCompra(compra));
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [trabalhando, setTrabalhando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const serie = compraTemSerie(compra);
  const rotulos = rotulosEscopoCompra(compra.modo);

  useEffect(() => {
    if (passo !== 'editar' || categorias.length > 0) return;
    let vivo = true;
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, [passo, categorias.length]);

  async function executar(acao: () => Promise<unknown>, ok: string) {
    setTrabalhando(true);
    try { await acao(); sucesso(ok); onMudou(); }
    catch (e) { erro((e as Error).message || 'Não foi possível concluir.'); }
    finally { setTrabalhando(false); }
  }

  function salvar(escopo: EscopoCompra) {
    const msg = erroDaEdicaoCompra(form);
    if (msg) { setAviso(msg); return; }
    const { url, corpo } = montarEdicaoCompra(compra.id, form, escopo);
    void executar(() => api.put(url, corpo), 'Compra atualizada.');
  }
  const excluir = (escopo: EscopoCompra) => executar(() => api.delete(urlExcluirCompra(compra.id, escopo)), 'Compra excluída.');
  function mudar<K extends keyof FormEdicaoCompra>(campo: K, valor: FormEdicaoCompra[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`Compra: ${compra.descricao}`} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{passo === 'editar' ? 'Editar compra' : passo === 'excluir' ? 'Excluir compra' : 'Compra'}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          {passo === 'detalhe' && (
            <>
              <div className="fn-acao-resumo">
                <strong>{compra.descricao}{compra.parcela ? ` (${compra.parcela})` : ''}</strong>
                <span style={{ color: 'var(--red)', fontSize: 22, fontWeight: 800 }}>{fmt(compra.valor)}</span>
                <small>{compra.categoria ?? 'Sem categoria'} · {dataBr(compra.data)}</small>
                {compra.observacao && <small className="fn-obs">{compra.observacao}</small>}
              </div>
              <button type="button" className="btn-secondary" onClick={() => setPasso('editar')}>Editar</button>
              <button type="button" className="btn-ghost fn-excluir" onClick={() => setPasso('excluir')}>Excluir</button>
            </>
          )}

          {passo === 'editar' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ec-valor">{compra.modo === 'parcelada' ? 'Valor da parcela' : 'Valor'}</label>
                <CampoValorCalculadora id="fn-ec-valor" value={form.valor} onChange={v => mudar('valor', v)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ec-desc">Descrição</label>
                <input id="fn-ec-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ec-cat">Categoria</label>
                <select id="fn-ec-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
                  <option value="">Escolha…</option>
                  {categoriasDoTipo(categorias, 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ec-data">Data da compra</label>
                <input id="fn-ec-data" type="date" value={form.data} onChange={e => mudar('data', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-ec-obs">Observação (opcional)</label>
                <input id="fn-ec-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
              </div>
              {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
              {serie ? (
                <>
                  <p className="fn-fatura-info">Esta compra se repete. A mudança vale para:</p>
                  <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => salvar('unica')}>{rotulos.unica}</button>
                  <button type="button" className="btn-secondary" disabled={trabalhando} onClick={() => salvar('todas')}>{rotulos.todas}</button>
                </>
              ) : (
                <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => salvar('unica')}>{trabalhando ? 'Salvando…' : 'Salvar'}</button>
              )}
              <button type="button" className="btn-ghost" onClick={() => { setPasso('detalhe'); setAviso(null); }}>Voltar</button>
            </>
          )}

          {passo === 'excluir' && (
            <>
              <p>Excluir “{compra.descricao}”? Não dá para desfazer.</p>
              {serie ? (
                <>
                  <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('unica')}>{rotulos.unica}</button>
                  <button type="button" className="btn-secondary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('todas')}>{rotulos.todas}</button>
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
