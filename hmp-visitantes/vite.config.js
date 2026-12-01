import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'

// Em desenvolvimento, o Vite (porta 5173) repassa /api e /uploads para o servidor local (porta 3000).
const API = `http://localhost:${process.env.PORT || 3000}`;

export default defineConfig({
  logLevel: 'error',
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': API,
      '/uploads': API,
    },
  },
});
