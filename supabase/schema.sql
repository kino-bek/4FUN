-- =====================================================
-- 4FUN: схема базы данных Supabase
-- Supabase -> SQL Editor -> New query -> вставить -> Run
-- =====================================================

-- 1. Профили пользователей (роль: user / admin)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

-- 2. Каталог игр (is_active = false -> «технические работы»)
create table if not exists public.games (
  id text primary key,
  title text not null,
  category text not null,
  description text not null,
  playing text not null default '0',
  icon text not null,
  hover_color text not null default 'purple',
  is_active boolean not null default true,
  sort_order int not null default 0
);

-- 3. Результаты игр
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  game_id text not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  player text not null,
  score int not null check (score >= 0),
  time_seconds numeric not null default 0 check (time_seconds >= 0),
  created_at timestamptz not null default now()
);

-- 4. Автосоздание профиля при регистрации
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Функция «я админ?» (security definer, чтобы не было рекурсии в RLS)
create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 6. Row Level Security
alter table public.profiles enable row level security;
alter table public.games    enable row level security;
alter table public.scores   enable row level security;

-- profiles: видеть свой профиль, админ видит всех. Изменять роль через сайт нельзя.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

-- games: читают все вошедшие, менять может только админ
drop policy if exists "games_select" on public.games;
create policy "games_select" on public.games for select to authenticated using (true);
drop policy if exists "games_update_admin" on public.games;
create policy "games_update_admin" on public.games for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- scores: читают все вошедшие, писать только свои, удалять только админ
drop policy if exists "scores_select" on public.scores;
create policy "scores_select" on public.scores for select to authenticated using (true);
drop policy if exists "scores_insert_own" on public.scores;
create policy "scores_insert_own" on public.scores for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "scores_delete_admin" on public.scores;
create policy "scores_delete_admin" on public.scores for delete to authenticated
  using (public.is_admin());

-- 7. Стартовые данные: игры
insert into public.games (id,title,category,description,playing,icon,hover_color,sort_order) values
 ('snake','Neon Snake','FEATURED','Управляйте светящимся серпентином, собирайте энерготочки и ставьте рекорды.','1.2k','fa-worm','pink',1),
 ('tictactoe','Cyber Tic-Tac-Toe','CLASSIC','Классические крестики-нолики в неоновом стиле против ИИ или друга.','840','fa-hashtag','blue',2),
 ('math','Quick Math','NEW','Проверьте скорость устного счета. Решайте примеры на время.','950','fa-bolt','emerald',3),
 ('fidget','Fidget Cube','RELAX','Кубик антистресс: переключатель вкл/выкл, кнопки, крутилка и звуки.','2.1k','fa-cube','purple',4),
 ('2048','Neon 2048','PUZZLE','Соединяйте плитки с одинаковыми числами и доберитесь до плитки 2048!','1.5k','fa-cubes','purple',5),
 ('reaction','Reaction Test','ARCADE','Проверьте скорость клика и реакцию. Попадайте по неоновым мишеням.','1.1k','fa-eye','pink',6),
 ('flappy','Flappy Bird','RETRO','Пролетайте сквозь неоновые колонны и ставьте новые рекорды высоты.','2.8k','fa-crow','yellow',7)
on conflict (id) do nothing;

-- 8. Сделать админом (ПОСЛЕ того как зарегистрировались на сайте):
-- update public.profiles set role = 'admin' where username = 'ВАШ_ЛОГИН';
