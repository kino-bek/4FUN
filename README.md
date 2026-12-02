# 4FUN — мини-игры (HTML + JS + Supabase)

Статический сайт для GitHub Pages. Бэкенд — Supabase (PostgreSQL + Auth + Row Level Security).

## Запуск
1. Supabase -> New project.
2. SQL Editor -> вставить `supabase/schema.sql` -> Run.
3. Authentication -> Providers -> Email -> выключить "Confirm email" (для удобной проверки).
4. Project Settings -> API: скопировать Project URL и anon public key в `config.js`.
5. Открыть сайт, зарегистрироваться, затем в SQL Editor:
   `update public.profiles set role = 'admin' where username = 'ВАШ_ЛОГИН';`
6. Выйти и войти заново — появится кнопка Admin.

## Роли
- user: играет, результаты сохраняются в `scores`
- admin: включает/отключает игры, видит пользователей и результаты, удаляет результаты
