-- Nənəgil bazası. Supabase-də SQL Editor-a bütövlükdə yapışdırıb "Run" basın.
-- Təkrar işlətmək təhlükəsizdir: mövcud məlumat silinmir.
-- Cədvəllər və funksiyalar yalnız gizli (secret) açarla açılır, brauzerdən birbaşa oxunmur.

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table if not exists public.qonaq (
  id bigint generated always as identity primary key,
  ad text not null,
  telefon text not null unique,
  parol text not null,
  yaradilib timestamptz not null default now()
);

create table if not exists public.sessiya (
  token text primary key,
  qonaq bigint references public.qonaq(id) on delete cascade, -- boşdursa, sahibin sessiyasıdır
  bitir timestamptz not null
);

create table if not exists public.bron (
  id bigint generated always as identity primary key,
  qonaq bigint not null references public.qonaq(id),
  otaq text not null,
  gelis date not null,
  gedis date not null,
  boyuk int not null,
  usaq int not null,
  balalar text not null default '',
  mebleg int not null,
  status text not null default 'gozleyir' check (status in ('gozleyir', 'tesdiq', 'legv')),
  yaradilib timestamptz not null default now(),
  check (gedis > gelis),
  -- Eyni otaq eyni günlərə iki dəfə verilə bilməz: bunu bazanın özü qoruyur
  constraint bron_ust_uste exclude using gist (otaq with =, daterange(gelis, gedis) with &&)
    where (status in ('gozleyir', 'tesdiq'))
);
create index if not exists bron_qonaq on public.bron (qonaq);

create table if not exists public.cehd (
  acar text primary key,
  say int not null,
  bitir timestamptz not null
);

alter table public.qonaq enable row level security;
alter table public.sessiya enable row level security;
alter table public.bron enable row level security;
alter table public.cehd enable row level security;

-- Cəhd limiti: 15 dəqiqədə p_max dəfəyə qədər true qaytarır
create or replace function public.ng_limit(p_acar text, p_max int) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare v int;
begin
  delete from cehd where bitir < now() and acar <> p_acar;
  insert into cehd as c values (p_acar, 1, now() + interval '15 minutes')
  on conflict (acar) do update set
    say = case when c.bitir < now() then 1 else c.say + 1 end,
    bitir = case when c.bitir < now() then now() + interval '15 minutes' else c.bitir end
  returning say into v;
  return v <= p_max;
end $$;

create or replace function public.ng_limit_sil(p_acar text) returns boolean
language sql set search_path = public, pg_temp as $$
  with d as (delete from cehd where acar = p_acar returning 1) select exists (select 1 from d)
$$;

-- Nömrə artıq varsa, null qaytarır
create or replace function public.ng_qonaq_yaz(p_ad text, p_telefon text, p_parol text) returns bigint
language sql set search_path = public, pg_temp as $$
  insert into qonaq (ad, telefon, parol) values (p_ad, p_telefon, p_parol)
  on conflict (telefon) do nothing returning id
$$;

create or replace function public.ng_qonaq_tap(p_telefon text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', id, 'ad', ad, 'parol', parol) from qonaq where telefon = p_telefon
$$;

create or replace function public.ng_sessiya_ac(p_token text, p_qonaq bigint) returns boolean
language plpgsql set search_path = public, pg_temp as $$
begin
  delete from sessiya where bitir < now();
  insert into sessiya values (p_token, p_qonaq, now() + interval '30 days');
  return true;
end $$;

create or replace function public.ng_sessiya_sil(p_token text) returns boolean
language sql set search_path = public, pg_temp as $$
  with d as (delete from sessiya where token = p_token returning 1) select exists (select 1 from d)
$$;

create or replace function public.ng_kim(p_token text) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object('id', q.id, 'ad', q.ad, 'sahib', s.qonaq is null)
  from sessiya s left join qonaq q on q.id = s.qonaq
  where s.token = p_token and s.bitir > now()
$$;

create or replace function public.ng_dolu(p_gelis date, p_gedis date) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(distinct otaq), '[]') from bron
  where status in ('gozleyir', 'tesdiq') and gelis < p_gedis and gedis > p_gelis
$$;

create or replace function public.ng_bron_yaz(p_qonaq bigint, p_otaq text, p_gelis date, p_gedis date,
  p_boyuk int, p_usaq int, p_balalar text, p_mebleg int, p_bugun date) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare v bigint;
begin
  perform 1 from qonaq where id = p_qonaq for update;
  if (select count(*) from bron where qonaq = p_qonaq and status = 'gozleyir' and gedis > p_bugun) >= 3 then
    return jsonb_build_object('xeta', 'cox');
  end if;
  insert into bron (qonaq, otaq, gelis, gedis, boyuk, usaq, balalar, mebleg)
  values (p_qonaq, p_otaq, p_gelis, p_gedis, p_boyuk, p_usaq, p_balalar, p_mebleg) returning id into v;
  return jsonb_build_object('id', v);
exception when exclusion_violation then
  return jsonb_build_object('xeta', 'dolu');
end $$;

create or replace function public.ng_bronlar(p_qonaq bigint) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(b) - 'qonaq' - 'yaradilib' order by b.id desc), '[]') from bron b where qonaq = p_qonaq
$$;

create or replace function public.ng_legv(p_id bigint, p_qonaq bigint, p_bugun date) returns boolean
language sql set search_path = public, pg_temp as $$
  with u as (update bron set status = 'legv'
    where id = p_id and qonaq = p_qonaq and status in ('gozleyir', 'tesdiq') and gelis > p_bugun returning 1)
  select exists (select 1 from u)
$$;

create or replace function public.ng_sahib_bronlar() returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object('ad', q.ad, 'telefon', q.telefon) order by b.gelis, b.id), '[]')
  from bron b join qonaq q on q.id = b.qonaq
$$;

create or replace function public.ng_status(p_id bigint, p_status text) returns boolean
language sql set search_path = public, pg_temp as $$
  with u as (update bron set status = p_status
    where id = p_id and p_status in ('tesdiq', 'legv') and status in ('gozleyir', 'tesdiq') returning 1)
  select exists (select 1 from u)
$$;

-- İcazələr: açıq açar (anon) və adi istifadəçi heç nəyə çata bilmir
revoke all on public.qonaq, public.sessiya, public.bron, public.cehd from public, anon, authenticated;
grant select, insert, update, delete on public.qonaq, public.sessiya, public.bron, public.cehd to service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ng\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
