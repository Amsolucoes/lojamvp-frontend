import { FormEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { tokenDaUrl } from '../../utils/confirmacaoEmail';
import './Login.css';

type Estado = 'confirmando' | 'confirmado' | 'erro';
type RespostaConfirmacao = { token?: string; nome?: string; email?: string; role?: string } | undefined;

const MSG_LINK_RUIM = 'Link inválido ou expirado. Peça um novo.';
const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// Página que o link do e-mail abre (/confirmar-email?token=...): confirma e já entra, ou explica e deixa pedir outro link.
export function ConfirmarEmail() {
  const { search } = useLocation();
  const navigate = useNavigate();
  const { setSessao } = useAuth();
  const token = tokenDaUrl(search);
  const [estado, setEstado] = useState<Estado>(token ? 'confirmando' : 'erro');
  const [erro, setErro] = useState(token ? '' : MSG_LINK_RUIM);
  const [email, setEmail] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  const jaConfirmou = useRef(false);   // o link é de uso único: nunca confirmar duas vezes

  useEffect(() => {
    if (!token || jaConfirmou.current) return;
    jaConfirmou.current = true;
    api.post<RespostaConfirmacao>('/api/auth/confirmar-email', { token }).then(r => {
      if (r?.token) {
        setSessao({ nome: r.nome ?? '', email: r.email ?? '', role: (r.role as 'admin' | 'operador') ?? 'admin', token: r.token });
        navigate('/', { replace: true });
      } else setEstado('confirmado');
    }).catch(e => { setErro((e as Error).message || MSG_LINK_RUIM); setEstado('erro'); });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function pedirOutro(ev: FormEvent) {
    ev.preventDefault();
    if (!emailValido(email)) { setErro('Informe um e-mail válido.'); return; }
    setEnviando(true); setErro(''); setAviso('');
    try {
      const r = await api.post<{ mensagem?: string } | undefined>('/api/auth/reenviar-confirmacao', { email: email.trim() });
      setAviso(r?.mensagem ?? 'Se o e-mail existir e ainda não estiver confirmado, enviamos um novo link.');
    } catch (e) { setErro((e as Error).message || 'Não foi possível enviar agora.'); }
    finally { setEnviando(false); }
  }

  return (
    <div className="login-bg">
      <div className="login-orb login-orb-1" />
      <div className="login-orb login-orb-2" />
      <div className="login-box">
        {estado === 'confirmando' && <p className="login-subtitle">Confirmando seu e-mail…</p>}

        {estado === 'confirmado' && (
          <div className="login-confirma">
            <div className="login-confirma-icone" aria-hidden="true"><CheckCircle2 size={30} /></div>
            <h1 className="login-title">E-mail confirmado!</h1>
            <p className="login-subtitle">Tudo certo. Agora é só entrar com o seu e-mail e a sua senha.</p>
            <button type="button" className="login-btn" onClick={() => navigate('/login', { replace: true })}>Entrar</button>
          </div>
        )}

        {estado === 'erro' && (
          <form className="login-confirma" onSubmit={e => void pedirOutro(e)} noValidate>
            <div className="login-confirma-icone" aria-hidden="true"><AlertCircle size={30} /></div>
            <h1 className="login-title">Não deu para confirmar</h1>
            {erro && <p className="login-erro" role="alert">{erro}</p>}
            {aviso && <p className="login-confirma-ok" role="status">{aviso}</p>}
            <div className="form-group" style={{ textAlign: 'left' }}>
              <label className="form-label" htmlFor="ce-email">Seu e-mail</label>
              <input id="ce-email" type="email" value={email} onChange={e => { setEmail(e.target.value); setErro(''); }} placeholder="seu@email.com" autoComplete="email" disabled={enviando} />
            </div>
            <button type="submit" className="login-btn" disabled={enviando}>Enviar novo link</button>
            <button type="button" className="login-link-btn" onClick={() => navigate('/login', { replace: true })}>Ir para o login</button>
          </form>
        )}
      </div>
    </div>
  );
}
