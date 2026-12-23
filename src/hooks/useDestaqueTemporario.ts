import { useEffect, useRef, useState } from 'react';

// Guarda uma "chave destacada" por um tempo curto, depois volta a null sozinha.
// Serve pra dar um feedback visual passageiro (ex: linha recém-adicionada a uma lista).
export function useDestaqueTemporario(duracaoMs = 1500) {
  const [chaveDestacada, setChaveDestacada] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function destacar(chave: string) {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setChaveDestacada(chave);
    timeoutRef.current = setTimeout(() => setChaveDestacada(null), duracaoMs);
  }

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  return { chaveDestacada, destacar };
}
