import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api } from '../services/api';
import { definirLoja, identificarUsuario } from '../observabilidade/sentry';
import { usuarioIdDoToken } from '../observabilidade/jwt';

interface Usuario {
  nome: string;
  email: string;
  role: 'admin' | 'operador';
  token: string;
}

interface AuthCtx {
  usuario: Usuario | null;
  login: (email: string, senha: string) => Promise<{ ok: boolean; erro?: string; bloqueado?: boolean; emailNaoConfirmado?: boolean }>;
  setSessao: (u: Usuario) => void;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

function salvarSessao(u: Usuario) {
  localStorage.setItem('loja:sessao', JSON.stringify(u));
}
function carregarSessao(): Usuario | null {
  try {
    const raw = localStorage.getItem('loja:sessao');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(() => carregarSessao());

  // Ao abrir o app com uma sessão já salva (sem passar pelo login), registra o acesso mesmo assim
  useEffect(() => {
    if (usuario) {
      identificarUsuario(usuarioIdDoToken(usuario.token));
      api.get('/api/auth/me').catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function login(email: string, senha: string) {
    try {
      const res = await api.post<{ token: string; nome: string; email: string; role: string }>(
        '/api/auth/login',
        { email, senha }
      );

      const u: Usuario = {
        nome:  res.nome,
        email: res.email,
        role:  res.role as 'admin' | 'operador',
        token: res.token,
      };

      setUsuario(u);
      salvarSessao(u);
      identificarUsuario(usuarioIdDoToken(u.token));
      return { ok: true };
    } catch (err) {
      const e = err as Error & { bloqueado?: boolean; codigo?: string };
      return { ok: false, erro: e.message, bloqueado: e.bloqueado === true, emailNaoConfirmado: e.codigo === 'email_nao_confirmado' };
    }
  }

  function setSessao(u: Usuario) {
    setUsuario(u);
    salvarSessao(u);
    identificarUsuario(usuarioIdDoToken(u.token));
  }

  function logout() {
    setUsuario(null);
    localStorage.removeItem('loja:sessao');
    identificarUsuario(null);
    definirLoja(null);
  }

  return <Ctx.Provider value={{ usuario, login, setSessao, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}