import { Plus, X } from 'lucide-react';
import {
  ItemDoKit, adicionarItemDoKit, removerItemDoKit, trocarProdutoDoItem, trocarQuantidadeDoItem,
} from '../utils/kit';

export interface ProdutoParaKit {
  id: string;
  nome: string;
  precoVenda: number;
  estoque: number;
}

interface Props {
  itens: ItemDoKit[];
  onChange: (itens: ItemDoKit[]) => void;
  candidatos: ProdutoParaKit[];                  // produtos que podem entrar no kit
  nomeDe: (produtoId: string) => string | undefined;  // nome de um item que já não está entre os candidatos (ex.: foi inativado)
  estoqueVirtual: number;                        // quantos kits dá para montar agora
}

function moeda(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Lista de itens do kit promocional: produto + quantidade por kit (o mesmo produto pode repetir).
export function KitItensEditor({ itens, onChange, candidatos, nomeDe, estoqueVirtual }: Readonly<Props>) {
  return (
    <div style={{ gridColumn: '1/-1' }}>
      <label className="form-label">Itens do kit (mínimo 2)</label>
      {itens.map((item, idx) => (
        <div key={idx} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
          <select style={{ flex: 1 }} aria-label={`Produto do item ${idx + 1}`} value={item.produtoId}
            onChange={e => onChange(trocarProdutoDoItem(itens, idx, e.target.value))}>
            <option value="">Escolha o produto…</option>
            {candidatos.map(p => (
              <option key={p.id} value={p.id}>{p.nome} — {moeda(p.precoVenda)} ({p.estoque} em estoque)</option>
            ))}
            {item.produtoId && !candidatos.some(p => p.id === item.produtoId) && (
              <option value={item.produtoId}>{nomeDe(item.produtoId) ?? 'Produto'}</option>
            )}
          </select>
          <input type="number" min={1} step={1} style={{ width: 80 }} value={item.quantidade}
            aria-label={`Quantidade do item ${idx + 1}`}
            title="Quantidade deste produto em cada kit"
            onChange={e => onChange(trocarQuantidadeDoItem(itens, idx, e.target.value))} />
          <button type="button" className="btn-secondary" title="Remover item" aria-label={`Remover item ${idx + 1}`}
            onClick={() => onChange(removerItemDoKit(itens, idx))}><X size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-secondary" onClick={() => onChange(adicionarItemDoKit(itens))}>
        <Plus size={14} /> Adicionar item
      </button>
      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6 }}>
        O kit não tem estoque próprio: cada venda baixa o estoque de cada item. Dá para montar agora: <strong>{estoqueVirtual} kit(s)</strong>.
        O preço de custo do kit é a soma do custo dos itens.
      </p>
    </div>
  );
}
