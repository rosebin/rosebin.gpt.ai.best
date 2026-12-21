-- 판타지타운 공지 사이트 스키마 (Supabase SQL Editor에서 1회 실행, 재실행 안전)
create extension if not exists pgcrypto;

create table if not exists public.settings (
  id int primary key check (id = 1),
  admin_password_hash text not null,
  guild_password_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'notice',
  badge text not null default '공지',
  title text not null,
  subtitle text not null default '',
  body text not null default '',
  when_text text not null default '',
  who_text text not null default '',
  where_text text not null default '',
  reward text not null default '',
  note text not null default '',
  cta text not null default '',
  sign text not null default '판타지타운 길드마스터 도달',
  theme text not null default 'royal' check (theme in ('royal','ivory','midnight')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.roster (
  nickname text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices(id) on delete cascade,
  nickname text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_notice_idx on public.comments(notice_id, created_at);

create table if not exists public.confirmations (
  notice_id uuid not null references public.notices(id) on delete cascade,
  nickname text not null,
  confirmed_at timestamptz not null default now(),
  primary key (notice_id, nickname)
);

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  success boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_ip_idx on public.login_attempts(ip, created_at desc);

-- RLS 활성화 + 공개 정책 없음 = anon/authenticated 키로는 아무것도 못 읽고 못 씀.
-- 서버의 service_role 키만 RLS를 우회해 접근한다.
alter table public.settings enable row level security;
alter table public.notices enable row level security;
alter table public.roster enable row level security;
alter table public.comments enable row level security;
alter table public.confirmations enable row level security;
alter table public.login_attempts enable row level security;

-- v2: 공개 공지(로그인 없이 열람) 여부. 기존 DB에도 다시 실행하면 칸만 추가됨.
alter table public.notices add column if not exists published boolean not null default false;
