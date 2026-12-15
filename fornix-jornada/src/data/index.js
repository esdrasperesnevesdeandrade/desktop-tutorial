import { demo } from './demo.js';
import { criarSupabase } from './supabase.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Com as variáveis do Supabase usa o banco real; sem elas, o modo demonstração. */
export const db = url && chave ? criarSupabase(url, chave) : demo;
