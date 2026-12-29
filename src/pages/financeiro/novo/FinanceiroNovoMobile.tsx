import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EstadoVazio } from '../../../components/Skeleton';
import { useFinanceiroNovo } from '../../../hooks/useFinanceiroNovo';
import { setMobileShellOverride } from '../../../utils/mobileShellOverride';
import { alternarClaroEscuro, estaEscuro } from '../../../utils/temaClaroEscuro';
import { ABAS_NOVAS, NavFinanceiroNovo, type AbaNova } from './NavFinanceiroNovo';
import { CartoesNovo } from './CartoesNovo';
import { ContasNovo } from './ContasNovo';
import { InicioNovo } from './InicioNovo';
import { MovimentosNovo } from './MovimentosNovo';
import { TopoFinanceiroNovo } from './TopoFinanceiroNovo';
import type { FiltroSituacaoMov, FiltroTipoMov } from '../../../utils/movimentosNovo';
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
  const [filtroInicial, setFiltroInicial] = useState<{ tipo: FiltroTipoMov; situacao: FiltroSituacaoMov; n: number }>({ tipo: 'todas', situacao: 'tudo', n: 0 });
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
  function abrirMovimentos(tipo: FiltroTipoMov, situacao: FiltroSituacaoMov) {
    setFiltroInicial(f => ({ tipo, situacao, n: f.n + 1 }));
    mudarAba('movimentos');
  }
  function alternarTema() { alternarClaroEscuro(); setEscuro(estaEscuro()); }

  const rotulo = ABAS_NOVAS.find(a => a.key === aba)?.label ?? '';
  return (
    <div className="fn-shell">
      <TopoFinanceiroNovo mes={mes} ano={ano} escuro={escuro} onMudarMes={mudarMes}
        onAlternarTema={alternarTema} onConfig={() => navigate('/configuracoes')} />
      <div className="fn-conteudo" ref={conteudo}>
        {aba === 'inicio' && <InicioNovo mes={mes} ano={ano} onAbrirMovimentos={abrirMovimentos} />}
        {aba === 'movimentos' && (
          <MovimentosNovo key={filtroInicial.n} mes={mes} ano={ano} tipoInicial={filtroInicial.tipo} situacaoInicial={filtroInicial.situacao} />
        )}
        {aba === 'cartoes' && <CartoesNovo mes={mes} ano={ano} />}
        {aba === 'contas' && <ContasNovo mes={mes} ano={ano} />}
        {aba !== 'inicio' && aba !== 'movimentos' && aba !== 'cartoes' && aba !== 'contas' && (
          <EstadoVazio titulo={`${rotulo}: chega na próxima etapa`}
            dica="Este é o novo financeiro do celular, ainda em construção. O menu e o topo já são os definitivos."
            acao={<button type="button" className="btn-secondary" onClick={() => definirNovo(false)}>Voltar ao financeiro atual</button>} />
        )}
      </div>
      <NavFinanceiroNovo aba={aba} onMudar={mudarAba} />
    </div>
  );
}
