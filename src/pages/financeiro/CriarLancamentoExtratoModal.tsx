import { useState } from 'react';
import { X } from 'lucide-react';
import { dataLocalISO } from '../../utils/data';
import { categoriasParaLinha, dataBr, diaDaLinha, ehEntrada, erroDaDataDoLancamento, valorBr, type CategoriaSimples, type LinhaExtrato } from '../../utils/conciliacao';

interface Props {
  linha: LinhaExtrato;
  categorias: CategoriaSimples[];
  contaNome: string;
  salvando: boolean;
  onConfirmar: (dados: { categoriaId: string | null; descricao: string; data: string }) => void;
  onFechar: () => void;
}

// Cria, a partir da linha do extrato, um lançamento já pago/recebido na conta. A categoria é escolhida pelo usuário (pode ficar sem).
export function CriarLancamentoExtratoModal({ linha, categorias, contaNome, salvando, onConfirmar, onFechar }: Readonly<Props>) {
  const [categoriaId, setCategoriaId] = useState('');
  const [descricao, setDescricao] = useState(linha.descricao);
  const [data, setData] = useState(diaDaLinha(linha));
  const erroData = erroDaDataDoLancamento(data);
  const opcoes = categoriasParaLinha(categorias, linha.valor);
  const entrada = ehEntrada(linha.valor);

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvando && onFechar()}>
      <div className="modal" style={{ maxWidth: 440 }} role="dialog" aria-label="Criar lançamento a partir do extrato">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Criar lançamento</h2>
          <button className="btn-ghost" onClick={onFechar} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.5 }}>
            Vai criar {entrada ? 'uma entrada já recebida' : 'uma saída já paga'} de <strong>{valorBr(Math.abs(linha.valor))}</strong> no dia escolhido abaixo, na conta <strong>{contaNome}</strong>.
          </p>
          <div className="form-group">
            <label className="form-label" htmlFor="conc-cat">Categoria</label>
            <select id="conc-cat" value={categoriaId} onChange={e => setCategoriaId(e.target.value)}>
              <option value="">Sem categoria</option>
              {opcoes.map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="conc-data">Data do {entrada ? 'recebimento' : 'pagamento'} e do vencimento</label>
            <input id="conc-data" type="date" value={data} max={dataLocalISO()} onChange={e => setData(e.target.value)} />
            <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
              O extrato mostra {dataBr(linha.data)}, o dia em que o banco lançou. Se foi feito antes (ex.: débito de sábado que cai na segunda), corrija aqui.
            </span>
            {erroData && <span className="conc-aviso" role="alert">{erroData}</span>}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="conc-desc">Descrição</label>
            <input id="conc-desc" value={descricao} maxLength={150} onChange={e => setDescricao(e.target.value)} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onFechar} disabled={salvando}>Cancelar</button>
          <button className="btn-primary" disabled={salvando || !!erroData} onClick={() => onConfirmar({ categoriaId: categoriaId || null, descricao: descricao.trim(), data })}>
            {salvando ? 'Criando…' : 'Criar lançamento'}
          </button>
        </div>
      </div>
    </div>
  );
}
