-- تفضيل مظهر شخصي، لا يغير حسابات العائلات أو تقدم التلاميذ.
alter table public.profiles
  add column if not exists theme text not null default 'forest';

alter table public.profiles
  add constraint profiles_theme_check
  check (theme in ('forest', 'ocean', 'plum', 'rose', 'sand'));
