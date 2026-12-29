import { CreditCard, LayoutDashboard, ListOrdered, Target, Wallet, type LucideIcon } from 'lucide-react';

export type AbaNova = 'inicio' | 'movimentos' | 'planejar' | 'cartoes' | 'contas';

export const ABAS_NOVAS: ReadonlyArray<{ key: AbaNova; label: string; Icon: LucideIcon }> = [
  { key: 'inicio', label: 'Início', Icon: LayoutDashboard },
  { key: 'movimentos', label: 'Movimentos', Icon: ListOrdered },
  { key: 'planejar', label: 'Planejar', Icon: Target },
  { key: 'cartoes', label: 'Cartões', Icon: CreditCard },
  { key: 'contas', label: 'Contas', Icon: Wallet },
];

// Menu de baixo do novo financeiro: Início · Movimentos · Planejar · Cartões · Contas.
export function NavFinanceiroNovo({ aba, onMudar }: { aba: AbaNova; onMudar: (a: AbaNova) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Seções do financeiro">
      {ABAS_NOVAS.map(({ key, label, Icon }) => (
        <button key={key} type="button" className={`bottom-nav-item${key === aba ? ' active' : ''}`}
          aria-current={key === aba ? 'page' : undefined} onClick={() => onMudar(key)}>
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
