import { XCircle } from 'lucide-react';
import type { ItemVenda } from '../types';
import { textoDoCancelamento } from '../utils/vendasCanceladas';

// Lista os itens de uma venda. O item cancelado continua na lista, riscado em vermelho e com o selo "Cancelado"
// (dia e quem cancelou). Quem usa pode passar `onCancelar` para mostrar o botão de cancelar só aquele item.
export function ItensDaVenda({ itens, formatarQtd, onCancelar, podeCancelar }: {
  itens: ItemVenda[];
  formatarQtd: (item: ItemVenda) => string;
  onCancelar?: (item: ItemVenda) => void;
  podeCancelar?: (item: ItemVenda) => boolean;
}) {
  return (
    <>
      {itens.map((i, idx) => (
        <div key={i.id ?? `${i.produtoId}-${idx}`} className={i.cancelado ? 'item-venda item-venda-cancelado' : 'item-venda'}>
          <span className="item-venda-nome">{i.nomeProduto} ×{formatarQtd(i)}</span>
          {i.cancelado && (
            <>
              <span className="badge badge-red" style={{ marginLeft: 6, fontSize: 10 }}>Cancelado</span>
              <span className="item-venda-quem">{textoDoCancelamento(i)}</span>
            </>
          )}
          {!i.cancelado && onCancelar && (!podeCancelar || podeCancelar(i)) && (
            <button className="btn-ghost item-venda-cancelar no-print" title="Cancelar só este item (a venda continua)"
              onClick={() => onCancelar(i)}>
              <XCircle size={13} />
            </button>
          )}
        </div>
      ))}
    </>
  );
}
