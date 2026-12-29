import { useState } from 'react';
import { X } from 'lucide-react';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { type MetaPlano } from '../../../utils/planejarNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface BaseProps { onFechar: () => void; salvando: boolean }

interface LimiteProps extends BaseProps {
  nome: string; icone: string; tipo: 'pagar' | 'receber'; valorInicial: number;
  onSalvar: (ativo: boolean, valor: number) => void;
}

// Janela para ligar/desligar e mudar o limite (despesa) ou a meta de recebimento (receita) de uma categoria.
export function EditarLimiteSheet({ nome, icone, tipo, valorInicial, salvando, onSalvar, onFechar }: LimiteProps) {
  const [ativo, setAtivo] = useState(true);
  const [valor, setValor] = useState(valorInicial);
  const rotulo = tipo === 'pagar' ? 'Limite do mês' : 'Quanto espera receber no mês';
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`Planejar ${nome}`} style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{icone} {nome}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <label className="fn-check">
            <input type="checkbox" checked={ativo} onChange={e => setAtivo(e.target.checked)} />
            {tipo === 'pagar' ? 'Acompanhar o limite desta categoria' : 'Acompanhar esta receita'}
          </label>
          {ativo && (
            <div className="form-group" style={{ margin: '14px 0' }}>
              <label className="form-label" htmlFor="fn-limite-valor">{rotulo}</label>
              <CampoValorCalculadora id="fn-limite-valor" value={valor} onChange={setValor} />
            </div>
          )}
          <button type="button" className="btn-primary" style={{ width: '100%' }} disabled={salvando || (ativo && valor <= 0)}
            onClick={() => onSalvar(ativo, ativo ? valor : 0)}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  );
}

interface AporteProps extends BaseProps { meta: MetaPlano; onConfirmar: (valorComSinal: number) => void }

// Janela para guardar dinheiro numa meta (ou retirar).
export function AportarMetaSheet({ meta, salvando, onConfirmar, onFechar }: AporteProps) {
  const [valor, setValor] = useState(0);
  const [retirar, setRetirar] = useState(false);
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`Guardar em ${meta.nome}`} style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{meta.icone ?? '🎯'} {meta.nome}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <p className="fn-fatura-info" style={{ marginBottom: 12 }}>Guardado {fmt(meta.valorGuardado)} de {fmt(meta.valorAlvo)}</p>
          <div className="fn-abas" role="tablist" aria-label="Guardar ou retirar" style={{ marginBottom: 14 }}>
            <button type="button" role="tab" aria-selected={!retirar} className={`fn-aba fn-aba-receitas${!retirar ? ' on' : ''}`} onClick={() => setRetirar(false)}>Guardar</button>
            <button type="button" role="tab" aria-selected={retirar} className={`fn-aba fn-aba-despesas${retirar ? ' on' : ''}`} onClick={() => setRetirar(true)}>Retirar</button>
          </div>
          <div className="form-group" style={{ marginBottom: 14 }}>
            <label className="form-label" htmlFor="fn-aporte-valor">Valor</label>
            <CampoValorCalculadora id="fn-aporte-valor" value={valor} onChange={setValor} />
          </div>
          <button type="button" className="btn-primary" style={{ width: '100%' }} disabled={salvando || valor <= 0}
            onClick={() => onConfirmar(retirar ? -valor : valor)}>{salvando ? 'Salvando…' : retirar ? 'Retirar' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}
