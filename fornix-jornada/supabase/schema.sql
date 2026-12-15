-- FÓRNIX Jornada · estrutura do banco (Supabase / PostgreSQL)
-- Rode este arquivo inteiro no SQL Editor do seu projeto Supabase.

create table if not exists unidades (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  endereco text,
  lat double precision not null,
  lng double precision not null,
  raio_m integer not null default 150,
  criado_em timestamptz not null default now()
);

create table if not exists profissionais (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text not null,
  registro text,
  email text unique,
  valor_hora numeric(10,2) not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- Quem acessa o sistema: liga o login (auth.users) ao papel e ao profissional.
create table if not exists perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  papel text not null check (papel in ('gestor', 'profissional')),
  profissional_id uuid references profissionais(id) on delete set null
);

create table if not exists plantoes (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references profissionais(id) on delete cascade,
  unidade_id uuid not null references unidades(id) on delete restrict,
  setor text,
  inicio timestamptz not null,
  fim timestamptz not null,
  status text not null default 'agendado' check (status in ('agendado', 'cancelado')),
  criado_em timestamptz not null default now(),
  check (fim > inicio)
);

-- Impede dois plantões ativos do mesmo profissional no mesmo horário.
create extension if not exists btree_gist;
alter table plantoes drop constraint if exists plantoes_sem_conflito;
alter table plantoes add constraint plantoes_sem_conflito
  exclude using gist (profissional_id with =, tstzrange(inicio, fim) with &&)
  where (status <> 'cancelado');

create table if not exists registros_ponto (
  id uuid primary key default gen_random_uuid(),
  plantao_id uuid not null references plantoes(id) on delete cascade,
  profissional_id uuid not null references profissionais(id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida')),
  registrado_em timestamptz not null default now(),
  lat double precision,
  lng double precision,
  distancia_m integer,
  dentro_area boolean not null default false,
  metodo text not null default 'gps'
);

-- A hora do ponto é sempre a do servidor: o celular não consegue adiantar nem atrasar.
create or replace function ponto_hora_servidor() returns trigger language plpgsql as $$
begin
  new.registrado_em := now();
  return new;
end $$;
drop trigger if exists ponto_hora_servidor on registros_ponto;
create trigger ponto_hora_servidor before insert on registros_ponto
  for each row execute function ponto_hora_servidor();

-- Funções de apoio para as regras de acesso
create or replace function eh_gestor() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and papel = 'gestor');
$$;
create or replace function meu_profissional_id() returns uuid language sql stable security definer set search_path = public as $$
  select profissional_id from perfis where id = auth.uid();
$$;

alter table unidades enable row level security;
alter table profissionais enable row level security;
alter table perfis enable row level security;
alter table plantoes enable row level security;
alter table registros_ponto enable row level security;

-- Unidades e profissionais: todos logados leem, só o gestor altera.
drop policy if exists unidades_ler on unidades;
create policy unidades_ler on unidades for select to authenticated using (true);
drop policy if exists unidades_gestor on unidades;
create policy unidades_gestor on unidades for all to authenticated using (eh_gestor()) with check (eh_gestor());

drop policy if exists profissionais_ler on profissionais;
create policy profissionais_ler on profissionais for select to authenticated using (eh_gestor() or id = meu_profissional_id());
drop policy if exists profissionais_gestor on profissionais;
create policy profissionais_gestor on profissionais for all to authenticated using (eh_gestor()) with check (eh_gestor());

drop policy if exists perfis_ler on perfis;
create policy perfis_ler on perfis for select to authenticated using (id = auth.uid() or eh_gestor());
drop policy if exists perfis_gestor on perfis;
create policy perfis_gestor on perfis for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- Plantões: gestor tudo; profissional só vê os seus.
drop policy if exists plantoes_ler on plantoes;
create policy plantoes_ler on plantoes for select to authenticated using (eh_gestor() or profissional_id = meu_profissional_id());
drop policy if exists plantoes_gestor on plantoes;
create policy plantoes_gestor on plantoes for all to authenticated using (eh_gestor()) with check (eh_gestor());

-- Ponto: profissional registra e vê só o próprio, em plantão que é dele; gestor vê tudo.
drop policy if exists ponto_ler on registros_ponto;
create policy ponto_ler on registros_ponto for select to authenticated using (eh_gestor() or profissional_id = meu_profissional_id());
drop policy if exists ponto_registrar on registros_ponto;
create policy ponto_registrar on registros_ponto for insert to authenticated with check (
  profissional_id = meu_profissional_id()
  and exists (select 1 from plantoes p where p.id = plantao_id and p.profissional_id = meu_profissional_id())
);
drop policy if exists ponto_gestor on registros_ponto;
create policy ponto_gestor on registros_ponto for update to authenticated using (eh_gestor()) with check (eh_gestor());
