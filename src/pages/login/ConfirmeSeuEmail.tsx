import { useEffect, useRef, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { api } from '../../services/api';
import { emailMascarado, ESPERA_REENVIO_SEGUNDOS } from '../../utils/confirmacaoEmail';

interface Props { email: string; onVoltar: () => void; falhouEnvio?: boolean }

const MSG_PADRAO = 'Enviamos um novo link. Olhe também a caixa de spam.';

// "Confirme seu e-mail": aparece depois do cadastro e quando alguém tenta entrar sem ter confirmado.
export function ConfirmeSeuEmail({ email, onVoltar, falhouEnvio = false }: Props) {
  const [enviando, setEnviando] = useState(false);
  const [espera, setEspera] = useState(0);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const emAndamento = useRef(false);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setInterval(() => setEspera(s => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [espera > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reenviar() {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setEnviando(true); setErro(''); setAviso('');
    try {
      const r = await api.post<{ mensagem?: string } | undefined>('/api/auth/reenviar-confirmacao', { email });
      setAviso(r?.mensagem ?? MSG_PADRAO);
      setEspera(ESPERA_REENVIO_SEGUNDOS);
    } catch (e) {
      setErro((e as Error).message || 'Não foi possível reenviar agora. Tente de novo em instantes.');
    } finally { emAndamento.current = false; setEnviando(false); }
  }

  return (
    <div className="login-confirma">
      <div className="login-confirma-icone" aria-hidden="true"><MailCheck size={30} /></div>
      <h1 className="login-title">Confirme seu e-mail</h1>
      {falhouEnvio ? (
        <>
          <p className="login-subtitle">Sua conta foi criada, mas <strong>não conseguimos enviar</strong> o e-mail para <strong>{emailMascarado(email)}</strong> agora.</p>
          <p className="login-erro" role="alert">Toque em “Reenviar e-mail” para tentar de novo.</p>
        </>
      ) : (
        <p className="login-subtitle">
          Enviamos um link para <strong>{emailMascarado(email)}</strong>. Abra o e-mail e toque em “Confirmar e-mail” para liberar o seu acesso.
          O link vale por 24 horas. Não achou? Olhe também a caixa de spam.
        </p>
      )}
      {aviso && <p className="login-confirma-ok" role="status">{aviso}</p>}
      {erro && <p className="login-erro" role="alert">{erro}</p>}
      <button type="button" className="login-btn" disabled={enviando || espera > 0} onClick={() => void reenviar()}>
        {espera > 0 ? `Reenviar e-mail (${espera}s)` : 'Reenviar e-mail'}
      </button>
      <button type="button" className="login-link-btn" onClick={onVoltar}>Voltar ao login</button>
    </div>
  );
}
