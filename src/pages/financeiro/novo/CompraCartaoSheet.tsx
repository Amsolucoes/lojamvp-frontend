import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { CampoTagsNovo } from './CampoTagsNovo';
import { rotuloDaBandeira } from '../../../utils/cartaoVisualNovo';
import { dataLocalISO } from '../../../utils/data';
import { erroDaCompra, formCompraVazio, montarCompra, ROTULO_REPETICAO_COMPRA, type FormCompra, type RepeticaoCompra } from '../../../utils/comprasCartaoNovo';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';
import { CampoDataNovo } from './CampoDataNovo';

interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
interface CartaoOpcao { id: string; nome: string; bandeira?: string | null; ativo?: boolean }
interface Props { cartaoId: string; cartaoNome: string; bandeira?: string | null; visual: { fundo: string; texto: string }; onFechar: () => void; onCriada: () => void }

// Janela de lançar uma compra no cartão: única, parcelada ou fixa (todo mês).
export function CompraCartaoSheet({ cartaoId, cartaoNome, bandeira, visual, onFechar, onCriada }: Props) {
  const { sucesso, erro } = useToast();
  const hoje = dataLocalISO();
  const [form, setForm] = useState<FormCompra>(() => formCompraVazio(hoje));
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cartoes, setCartoes] = useState<CartaoOpcao[]>([]);
  const [cartaoEscolhido, setCartaoEscolhido] = useState(cartaoId);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem lista */ });
    api.get<CartaoOpcao[]>('/api/financeiro/cartoes').then(l => { if (vivo && Array.isArray(l)) setCartoes(l.filter(c => c.ativo !== false)); }).catch(() => { /* só o cartão aberto */ });
    return () => { vivo = false; };
  }, []);

  function mudar<K extends keyof FormCompra>(campo: K, valor: FormCompra[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDaCompra(form);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      const { url, corpo } = montarCompra(cartaoEscolhido, form);
      await api.post(url, corpo);
      sucesso('Compra lançada!');
      onCriada();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível lançar.');
    } finally { setSalvando(false); }
  }

  const opcoesCartao = cartoes.some(c => c.id === cartaoId) ? cartoes : [{ id: cartaoId, nome: cartaoNome, bandeira }, ...cartoes];
  const escolhido = opcoesCartao.find(c => c.id === cartaoEscolhido);
  const nomeEscolhido = escolhido?.nome ?? cartaoNome;
  const bandeiraEscolhida = escolhido?.bandeira ?? bandeira;
  const ordem: RepeticaoCompra[] = ['avulsa', 'fixa', 'parcelada'];
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Nova compra no cartão" style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          <h2 className="fn-form-titulo">Nova compra no cartão</h2>
          <div className="fn-cartao-chip-form" style={{ background: visual.fundo, color: visual.texto }}>
            <span>💳 {nomeEscolhido}</span><span>{rotuloDaBandeira(bandeiraEscolhida)}</span>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cp-cartao">Cartão</label>
            <select id="fn-cp-cartao" value={cartaoEscolhido} onChange={e => setCartaoEscolhido(e.target.value)}>
              {opcoesCartao.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cp-desc">Descrição</label>
            <input id="fn-cp-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} placeholder="Ex.: Mercado, Netflix" />
          </div>
          <div className="fn-dois">
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-cp-valor">{form.modo === 'parcelada' ? 'Valor da parcela' : 'Valor (R$)'}</label>
              <CampoValorCalculadora id="fn-cp-valor" value={form.valor} onChange={v => mudar('valor', v)} />
            </div>
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-cp-data">{form.modo === 'parcelada' ? '1ª compra' : 'Data da compra'}</label>
              <CampoDataNovo id="fn-cp-data" value={form.data} onChange={v => mudar('data', v)} />
            </div>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cp-cat">Categoria</label>
            <select id="fn-cp-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
              <option value="">Escolha…</option>
              {categoriasDoTipo(categorias, 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cp-obs">Observação <span>(opcional)</span></label>
            <textarea id="fn-cp-obs" rows={2} maxLength={200} placeholder="Ex.: combinado por WhatsApp, nota fiscal 1234" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
          </div>
          <CampoTagsNovo value={form.tags} onChange={t => mudar('tags', t)} />
          <div className="fn-campo">
            <span className="fn-campo-rotulo" id="fn-cp-rep">Repetição</span>
            <div className="fn-seg" role="group" aria-labelledby="fn-cp-rep">
              {ordem.map(r => (
                <button key={r} type="button" aria-pressed={form.modo === r} className={form.modo === r ? 'on' : ''} onClick={() => mudar('modo', r)}>{ROTULO_REPETICAO_COMPRA[r]}</button>
              ))}
            </div>
          </div>
          {form.modo === 'parcelada' && (
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-cp-parc">Número de parcelas</label>
              <input id="fn-cp-parc" type="number" min={2} max={60} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
            </div>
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
