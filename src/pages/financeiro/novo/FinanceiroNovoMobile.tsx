import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { setMobileShellOverride } from '../../../utils/mobileShellOverride';
import { alternarClaroEscuro, estaEscuro } from '../../../utils/temaClaroEscuro';
import { NavFinanceiroNovo, type AbaNova } from './NavFinanceiroNovo';
import { CartoesNovo } from './CartoesNovo';
import { ContasNovo } from './ContasNovo';
import { NovoLancamentoSheet } from './NovoLancamentoSheet';
import { PlanejarNovo } from './PlanejarNovo';
import { InicioNovo } from './InicioNovo';
import { MovimentosNovo } from './MovimentosNovo';
import { TopoFinanceiroNovo } from './TopoFinanceiroNovo';
import type { FiltroSituacaoMov, FiltroTipoMov } from '../../../utils/movimentosNovo';
import './FinanceiroNovoMobile.css';

const reduzirMovimento = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Novo financeiro do celular (ainda atrás do sinalizador): topo fixo, menu de baixo e o "sobe para o topo" ao trocar de mês.
export function FinanceiroNovoMobile() {
  const navigate = useNavigate();
  const hoje = new Date();
  const [aba, setAba] = useState<AbaNova>('inicio');
  const [mes, setMes] = useState(hoje.getMonth());
  const [ano, setAno] = useState(hoje.getFullYear());
  const [filtroInicial, setFiltroInicial] = useState<{ tipo: FiltroTipoMov; situacao: FiltroSituacaoMov; n: number }>({ tipo: 'todas', situacao: 'tudo', n: 0 });
  const [lancando, setLancando] = useState(false);
  const [versao, setVersao] = useState(0);   // muda quando algo foi lançado: as listas abertas buscam de novo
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

  return (
    <div className={`fn-shell${aba === 'movimentos' && filtroInicial.tipo !== 'todas' ? ` fn-tela-${filtroInicial.tipo}` : ''}`}>
      <TopoFinanceiroNovo mes={mes} ano={ano} escuro={escuro} onMudarMes={mudarMes}
        soMes={aba === 'planejar'} onAlternarTema={alternarTema} onConfig={() => navigate('/configuracoes')} />
      <div className="fn-conteudo" ref={conteudo}>
        {aba === 'inicio' && <InicioNovo key={`i${versao}`} mes={mes} ano={ano} onAbrirMovimentos={abrirMovimentos} />}
        {aba === 'movimentos' && (
          <MovimentosNovo key={`${filtroInicial.n}-${versao}`} mes={mes} ano={ano} tipoInicial={filtroInicial.tipo} situacaoInicial={filtroInicial.situacao}
            onTipo={tipo => setFiltroInicial(f => ({ ...f, tipo }))} />
        )}
        {aba === 'cartoes' && <CartoesNovo mes={mes} ano={ano} />}
        {aba === 'contas' && <ContasNovo mes={mes} ano={ano} />}
        {aba === 'planejar' && <PlanejarNovo mes={mes} ano={ano} />}
      </div>
      {(aba === 'inicio' || aba === 'movimentos') && (
        <button type="button" className="fn-fab" aria-label="Novo lançamento" onClick={() => setLancando(true)}><Plus size={26} /></button>
      )}
      {lancando && (
        <NovoLancamentoSheet tipoInicial={aba === 'movimentos' && filtroInicial.tipo === 'receitas' ? 'receber' : 'pagar'} onFechar={() => setLancando(false)}
          onCriado={() => { setLancando(false); setVersao(v => v + 1); }} />
      )}
      <NavFinanceiroNovo aba={aba} onMudar={mudarAba} />
    </div>
  );
}
