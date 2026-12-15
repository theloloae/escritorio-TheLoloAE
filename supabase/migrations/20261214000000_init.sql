-- Escritório Virtual — Etapa 1. Rode no SQL Editor do Supabase.
create extension if not exists pgcrypto;

create table employees (
  id text primary key, name text not null, role text not null,
  room text not null check (room in ('own','big')),
  priority text not null check (priority in ('alta','media','baixa')),
  model text not null check (model in ('pro','flash','flash-lite')),
  personality text not null, function_desc text not null, car text,
  proactive boolean not null default false,       -- fica de hora extra / nunca pede para sair
  proposes_ideas boolean not null default false,  -- pode propor "ideia bombástica"
  traits jsonb not null default '{}', sprite jsonb not null default '{}',
  active boolean not null default true,
  status text not null default 'offline', current_file text,
  mood text not null default 'focused', mood_reason text,
  break_until timestamptz, sort int not null default 0, created_at timestamptz default now()
);

create table settings (key text primary key, value jsonb not null);   -- só service role
create table quota_daily (
  date date not null, employee_id text not null,  -- inclui 'ceo_meeting' e 'ceo_direct'
  allocated int not null, extra_grant int not null default 0,
  borrowed_in int not null default 0, lent_out int not null default 0, used int not null default 0,
  primary key (date, employee_id)
);
create table token_usage (
  id bigserial primary key, employee_id text not null, bucket text not null default 'team',
  model text, tokens int not null, created_at timestamptz not null default now()
);
create index on token_usage (employee_id, created_at);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  employee_id text references employees(id) on delete set null,
  title text not null, steps jsonb not null default '[]', current_step int not null default 0,
  status text not null default 'todo' check (status in ('todo','doing','in_review','done','cancelled')),
  priority int not null default 0,
  source text not null default 'ceo',            -- ceo | helena | auto | proposal | meeting
  target_files text[] not null default '{}',
  needs_decision jsonb, decision_note text, feedback text, result text,
  no_followup boolean not null default false, parent_id uuid,
  created_at timestamptz default now(), completed_at timestamptz
);
create table work_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references tasks(id) on delete cascade, author_id text,
  changes jsonb not null,                        -- [{path, content} | {path, delete:true}]
  status text not null default 'awaiting_qa'
    check (status in ('awaiting_qa','approved','rejected','committed','failed')),
  review_note text, commit_urls text[] default '{}',
  created_at timestamptz default now(), reviewed_at timestamptz
);
create table board_events (
  id bigserial primary key, kind text not null, employee_id text, text text not null,
  created_at timestamptz default now()
);
create table activity_log (
  id bigserial primary key, kind text not null, employee_id text,
  title text not null, detail text, url text, created_at timestamptz default now()
);
create table leave_requests (
  id uuid primary key default gen_random_uuid(), date date not null, employee_id text not null,
  status text not null default 'pending'
    check (status in ('pending','waiting_lounge','accepted','denied','loan_granted','loan_failed')),
  note text, created_at timestamptz default now(), resolved_at timestamptz
);
create table proposals (
  id uuid primary key default gen_random_uuid(), employee_id text, title text not null,
  summary text, url text, source text,
  status text not null default 'pending'
    check (status in ('pending','explained','authorized','postponed','refused')),
  explanation text, created_at timestamptz default now(), decided_at timestamptz
);
create table pending_topics (
  id uuid primary key default gen_random_uuid(), employee_id text, title text not null,
  body text, url text, origin_proposal uuid,
  status text not null default 'pending' check (status in ('pending','agenda','deleted')),
  created_at timestamptz default now()
);
create table messages (
  id bigserial primary key, thread text not null, sender text not null check (sender in ('ceo','employee')),
  channel text not null default 'internal', kind text not null default 'custom',
  body text not null, read boolean not null default false, created_at timestamptz default now()
);
create table standups (date date primary key, plan jsonb, summary text, created_at timestamptz default now());
create table ceo_presence (id int primary key check (id = 1), online boolean not null default false, last_seen timestamptz);
insert into ceo_presence values (1, false, null);
create table trend_cache (
  url text primary key, source text, title text, summary text,
  fetched_at timestamptz default now(), evaluated boolean not null default false
);
create table push_subscriptions (endpoint text primary key, subscription jsonb not null, created_at timestamptz default now());
create table processed_wa_messages (id text primary key, created_at timestamptz default now());

-- Funções atômicas (só service role)
create function add_usage(p_date date, p_emp text, p_tokens int) returns void language sql as
$$ update quota_daily set used = used + p_tokens where date = p_date and employee_id = p_emp $$;
create function transfer_tokens(p_date date, p_from text, p_to text, p_amount int) returns void language sql as
$$ update quota_daily set lent_out = lent_out + p_amount where date = p_date and employee_id = p_from;
   update quota_daily set borrowed_in = borrowed_in + p_amount where date = p_date and employee_id = p_to $$;
revoke execute on function add_usage, transfer_tokens from public, anon, authenticated;

-- RLS: escrita só via service role (backend). Leitura só para a Eloá logada (Supabase Auth) — usada pelo Realtime.
do $$ declare t text; begin
  foreach t in array array['employees','quota_daily','token_usage','tasks','work_items','board_events','activity_log',
    'leave_requests','proposals','pending_topics','messages','standups','ceo_presence','trend_cache'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "ceo le" on %I for select to authenticated using (true)', t);
    execute format('alter publication supabase_realtime add table %I', t);
  end loop;
end $$;
alter table settings enable row level security;              -- sem policy = ninguém além do service role
alter table push_subscriptions enable row level security;
alter table processed_wa_messages enable row level security;

-- Elenco inicial (11 colaboradores: Eloá é a CEO/usuária, 10 funcionários)
insert into employees (id,name,role,room,priority,model,personality,function_desc,car,proactive,proposes_ideas,traits,sort) values
('helena','Helena Vasconcelos','Gerente de Projetos & Tech Lead','own','alta','pro','Workaholic / Proativa','Coordena a sprint, quebra ordens em tarefas, distribui entre a equipe, faz a Daily e fala com a CEO no WhatsApp.','SUV Preto VIP',true,true,'{}',1),
('viktor','Viktor Rezende','Supervisor de QA, Segurança & Guardião de Tokens','own','alta','pro','Perfeccionista / Ranzinza','Revisa todo código antes do commit, audita segredos, RLS e performance. Aponta só a linha exata a corrigir.','Sedan Esportivo Prata',true,false,'{}',2),
('icaro','Ícaro Nogueira','Analista de RH & Controlador de Verba','own','alta','flash-lite','Calculista / Justo / Prestativo','Controla cotas, empréstimos de tokens e recrutamento.','Sedan Híbrido Branco',false,false,'{}',3),
('luna','Luna Silveira','Designer UI/UX & Especialista Front-end','own','media','flash','Criativa / Animada / Proativa','Cria interfaces, paletas e componentes front-end.','Hatch Azul-Turquesa',false,true,'{}',4),
('caio','Caio Takahashi','Desenvolvedor Back-end & Arquitetura','own','media','flash','Calmo / Analítico / Responsável','Integrações, APIs, banco de dados e arquitetura.','Sedan Cinza Grafite',true,true,'{}',5),
('maya','Maya Ferraz','Desenvolvedora Front-end & Interatividade','big','baixa','flash-lite','Descontraída / Bem-humorada','Implementa interações e componentes de front-end simples.','Hatch Compacto Amarelo',false,false,'{"late_minutes":5}',6),
('theo','Theo Mendes','Conteúdo & Documentação Viva (README.md)','big','baixa','flash-lite','Tranquilo / Não liga para decoração','Mantém README.md e documentação atualizados após cada entrega aprovada.','Fusquinha Azul Claro',false,false,'{"plain_desk":true}',7),
('nina','Nina Duarte','Pesquisadora de Tendências & Apoio de QA','big','baixa','flash-lite','Curiosa / Tagarela / Ligada em novidades','Pesquisa tendências, traz links reais e apoia o QA.','Hatch Vermelho',false,true,'{}',8),
('beto','Beto Oliveira','Testes Automatizados & Manutenção','big','baixa','flash-lite','Metódico / Viciado em café','Escreve e roda testes básicos e faz manutenção.','Sedan Clássico Bege',false,false,'{"coffee_addict":true,"lend_threshold":0.6}',9),
('gabi','Gabi Costa','SEO, Acessibilidade & Micro-tarefas','big','baixa','flash-lite','Animada / Prestativa','SEO, acessibilidade e micro-tarefas de suporte.','Compacto Verde-Menta',false,false,'{"lends_always":true}',10);
