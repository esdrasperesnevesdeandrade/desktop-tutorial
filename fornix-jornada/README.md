# FÓRNIX Jornada · Escalas e registro de ponto

Sistema de gestão de plantões para cooperativas, grupos médicos, hospitais e prefeituras.

## O que esta versão (0.1) faz

**Gestor (web)**
- Visão geral: plantões do mês, pendências de ponto, conflitos e repasse previsto. Plantões de hoje com situação em tempo real.
- Escala semanal por profissional, com filtro por unidade. Bloqueia plantão sobreposto do mesmo profissional, plantão com fim antes do início ou com mais de 24h.
- Cadastro de profissionais (categoria, registro, valor por hora, ativo/inativo) e de unidades (coordenadas e raio da área de ponto).
- Registros de ponto com distância da unidade e indicação dentro/fora da área.
- Repasse do mês por profissional, com pendências e exportação para planilha (CSV para Excel).

**Profissional (celular)**
- Minha escala: próximo plantão e os seguintes.
- Bater ponto: entrada e saída por GPS, aceitas só dentro do raio da unidade. O ponto abre 1h antes do início e fecha 2h depois do fim.
- Meu repasse: valor confirmado no mês e pendências.

**Regra de pagamento desta versão:** paga as horas escaladas de cada plantão com entrada e saída registradas, limitadas ao horário da escala. Hora extra ainda não entra.

## Rodar no computador

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparecer (normalmente http://localhost:5173).

Sem configurar nada, o sistema abre em **modo demonstração**: dados de exemplo salvos só no navegador, login com um clique como gestor ou como profissional, e um botão para simular estar na unidade na hora de bater ponto.

Testes da lógica (conflitos, GPS, repasse): `npm test`.

## Usar com banco de dados real (Supabase)

1. Crie um projeto gratuito em https://supabase.com.
2. No projeto, abra **SQL Editor**, cole todo o arquivo `supabase/schema.sql` e rode.
3. Em **Project Settings › API**, copie a *Project URL* e a *anon public key*.
4. Copie `.env.example` para `.env` e preencha:
   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon
   ```
5. Crie os logins em **Authentication › Users › Add user** (e-mail e senha).
6. Dê o papel de cada login no SQL Editor:
   ```sql
   -- Gestor
   insert into perfis (id, nome, papel)
   select id, 'Nome do gestor', 'gestor' from auth.users where email = 'gestor@empresa.com';

   -- Profissional (cadastre o profissional antes, pela tela Profissionais, com o mesmo e-mail)
   insert into perfis (id, nome, papel, profissional_id)
   select u.id, p.nome, 'profissional', p.id
   from auth.users u join profissionais p on p.email = u.email
   where u.email = 'medico@empresa.com';
   ```

O banco garante as regras mesmo que alguém tente burlar a tela:
- Um profissional só vê os próprios plantões e pontos e só registra ponto em plantão dele.
- A hora do ponto é sempre a do servidor.
- Dois plantões do mesmo profissional nunca se sobrepõem.

## Publicar na internet

Qualquer hospedagem de site estático serve (Vercel, Netlify, Cloudflare Pages):
- comando de build `npm run build`;
- pasta `dist`;
- variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`;
- todas as rotas devem apontar para `index.html`.

O GPS do celular só funciona em endereço **https**.

## Próximas etapas sugeridas

1. Validar a área de ponto também no servidor (Edge Function), além da tela.
2. Troca de plantão entre profissionais com aprovação do gestor.
3. Check-in por NFC e foto/reconhecimento facial.
4. Várias empresas no mesmo sistema (multiempresa), para atender as duas clientes em uma instalação só.
5. Hora extra, adicional noturno e tabelas de valor por unidade, turno e categoria.
6. App instalável no celular (PWA) com notificações de escala.
7. Ponto conforme a Portaria 671/2021 (REP-P) com comprovante assinado.
