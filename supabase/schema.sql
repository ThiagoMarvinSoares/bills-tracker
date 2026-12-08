-- Finanças da Casa · estrutura do banco (Supabase → SQL Editor → cole e rode)

create extension if not exists pgcrypto;

create table if not exists cartoes (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,                -- ex.: "Visa do Fulano"
  dia_fechamento  int check (dia_fechamento between 1 and 31),
  dia_vencimento  int check (dia_vencimento between 1 and 31),
  ativo           boolean not null default true, -- "remover" um cartão com histórico só o esconde
  created_at      timestamptz not null default now()
);

create table if not exists lancamentos (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'despesa' check (kind in ('despesa', 'receita')),
  mes            date not null,                -- sempre o dia 1 do mês
  data           date,                          -- dia em que o gasto aconteceu (opcional)
  descricao      text not null,
  categoria      text,                          -- só despesas
  tipo           text check (tipo in ('Fixo', 'Parcelado', 'Variável', 'Pontual')),
  valor          numeric(12, 2) not null default 0,
  pago           boolean not null default false,
  observacao     text,
  grupo          uuid,                          -- liga as parcelas de uma mesma compra
  cartao_id      uuid references cartoes (id) on delete restrict,  -- null = débito/PIX/boleto
  parcela_atual  int,
  parcela_total  int,
  created_at     timestamptz not null default now()
);
create index if not exists lancamentos_mes_idx on lancamentos (mes);
create index if not exists lancamentos_grupo_idx on lancamentos (grupo);
create index if not exists lancamentos_cartao_idx on lancamentos (cartao_id, mes);

create table if not exists metas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  alvo        numeric(12, 2) not null default 0,
  guardado    numeric(12, 2) not null default 0,
  prazo       date,
  observacao  text,
  created_at  timestamptz not null default now()
);

-- Só as contas listadas em `membros` leem e escrevem. Estar logado não basta:
-- a chave anon é pública e o cadastro do Supabase vem ligado por padrão.
-- Depois de criar o usuário (Authentication → Users), rode:
--   insert into membros select id from auth.users where email = 'SEU-EMAIL';
create table if not exists membros (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table membros enable row level security;  -- sem policy: ninguém acessa pela API

create or replace function eh_da_casa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where user_id = auth.uid())
$$;

alter table cartoes enable row level security;
alter table lancamentos enable row level security;
alter table metas enable row level security;

drop policy if exists "so a casa" on cartoes;
create policy "so a casa" on cartoes
  for all to authenticated using (eh_da_casa()) with check (eh_da_casa());

drop policy if exists "logado pode tudo" on lancamentos;
drop policy if exists "so a casa" on lancamentos;
create policy "so a casa" on lancamentos
  for all to authenticated using (eh_da_casa()) with check (eh_da_casa());

drop policy if exists "logado pode tudo" on metas;
drop policy if exists "so a casa" on metas;
create policy "so a casa" on metas
  for all to authenticated using (eh_da_casa()) with check (eh_da_casa());

-- Pays (or un-pays) a whole card bill in one statement. security invoker: RLS still applies.
create or replace function pagar_fatura(p_cartao uuid, p_mes date, p_pago boolean)
returns void language sql security invoker as $$
  update lancamentos set pago = p_pago where cartao_id = p_cartao and mes = p_mes;
$$;
