import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { db } from './data/index.js';

const TABELAS = ['unidades', 'profissionais', 'plantoes', 'registros_ponto'];
export const DadosContexto = createContext(null);

/** Carrega todas as tabelas e oferece `recarregar` depois de cada alteração. */
export function useCarregarDados(usuario) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const recarregar = useCallback(async () => {
    try {
      const listas = await Promise.all(TABELAS.map((t) => db.listar(t)));
      setDados(Object.fromEntries(TABELAS.map((t, i) => [t, listas[i]])));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }, []);
  useEffect(() => {
    if (usuario) recarregar();
  }, [usuario, recarregar]);
  return { dados, erro, recarregar };
}

export const useDados = () => useContext(DadosContexto);
