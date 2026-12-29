import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EstadoVazio } from '../../../components/Skeleton';
import { useFinanceiroNovo } from '../../../hooks/useFinanceiroNovo';
import { setMobileShellOverride } from '../../../utils/mobileShellOverride';
import { alternarClaroEscuro, estaEscuro } from '../../../utils/temaClaroEscuro';
import { ABAS_NOVAS, NavFinanceiroNovo, type AbaNova } from './NavFinanceiroNovo';
import { TopoFinanceiroNovo } from './TopoFinanceiroNovo';
import './FinanceiroNovoMobile.css';

const reduzirMovimento = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Novo financeiro do celular (em construção, atrás do sinalizador). Por enquanto só a estrutura: topo fixo, menu de baixo
// e o "sobe para o topo" ao trocar de mês. O conteúdo de cada aba chega nas próximas etapas.
export function FinanceiroNovoMobile() {
  const navigate = useNavigate();
  const [, definirNovo] = useFinanceiroNovo();
  const hoje = new Date();
  const [aba, setAba] = useState<AbaNova>('inicio');
  const [mes, setMes] = useState(hoje.getMonth());
  const [ano, setAno] = useState(hoje.getFullYear());
  const [escuro, setEscuro] = useState(estaEscuro);
  const conteudo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileShellOverride(true);
    return () => setMobileShellOverride(false);
  }, []);

  function mudarMes(m: number, a: number) {
    setMes(m); setAno(a);
    conteudo.current?.scrollTo?.({ top: 0, behavior: reduzirMovimento() ? 'auto' : 'smooth' });
  }
  function mudarAba(a: AbaNova) {
    setAba(a);
    conteudo.current?.scrollTo?.({ top: 0 });
  }
  function alternarTema() { alternarClaroEscuro(); setEscuro(estaEscuro()); }

  const rotulo = ABAS_NOVAS.find(a => a.key === aba)?.label ?? '';
  return (
    <div className="fn-shell">
      <TopoFinanceiroNovo mes={mes} ano={ano} escuro={escuro} onMudarMes={mudarMes}
        onAlternarTema={alternarTema} onConfig={() => navigate('/configuracoes')} />
      <div className="fn-conteudo" ref={conteudo}>
        <EstadoVazio titulo={`${rotulo}: chega na próxima etapa`}
          dica="Este é o novo financeiro do celular, ainda em construção. O menu e o topo já são os definitivos."
          acao={<button type="button" className="btn-secondary" onClick={() => definirNovo(false)}>Voltar ao financeiro atual</button>} />
      </div>
      <NavFinanceiroNovo aba={aba} onMudar={mudarAba} />
    </div>
  );
}
