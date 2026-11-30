-- إشعارات الهاتف لكل عائلة. لا يغيّر سجلات التقدم أو الحسابات الحالية.
begin;

create schema if not exists extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create table if not exists public.push_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  route text not null,
  dedup_key text not null unique,
  due_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists push_events_pending_idx on public.push_events(due_at) where sent_at is null;
alter table public.push_events enable row level security;
revoke all on public.push_events from anon, authenticated;

create table if not exists public.push_deliveries (
  event_id uuid not null references public.push_events(id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  primary key (event_id, subscription_id)
);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from anon, authenticated;

create or replace function app_private.queue_push(
  target_student uuid, event_kind text, event_title text,
  event_body text, event_route text, event_key text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if target_student is null then return; end if;
  insert into public.push_events(student_id, kind, title, body, route, dedup_key)
  values (target_student, event_kind, left(event_title, 150), left(event_body, 300), event_route, event_key)
  on conflict (dedup_key) do nothing;
end;
$$;
revoke all on function app_private.queue_push(uuid, text, text, text, text, text) from public, anon, authenticated;

create or replace function app_private.session_push_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'active' then
      perform app_private.queue_push(new.student_id, 'session_started', 'بدأت جلسة دراسة',
        'بدأ التلميذ جلسة دراسة جديدة.', '/sessions', 'session:' || new.id || ':started');
    end if;
  elsif old.status is distinct from new.status and new.status in ('completed', 'cancelled') then
    perform app_private.queue_push(new.student_id, 'session_ended', 'انتهت جلسة دراسة',
      case when new.status = 'completed' then 'أكمل التلميذ جلسة الدراسة.' else 'أُلغيت جلسة الدراسة.' end,
      '/sessions', 'session:' || new.id || ':' || new.status);
  elsif old.paused_at is null and new.paused_at is not null then
    perform app_private.queue_push(new.student_id, 'session_paused', 'توقفت جلسة الدراسة مؤقتًا',
      coalesce(nullif(new.pause_reason, ''), 'تم إيقاف الجلسة مؤقتًا.'),
      '/sessions', 'session:' || new.id || ':paused:' || extract(epoch from new.paused_at)::bigint);
  elsif old.paused_at is not null and new.paused_at is null and new.status = 'active' then
    perform app_private.queue_push(new.student_id, 'session_resumed', 'استؤنفت جلسة الدراسة',
      'عاد التلميذ إلى جلسة الدراسة.', '/sessions',
      'session:' || new.id || ':resumed:' || extract(epoch from clock_timestamp())::bigint);
  end if;
  return new;
end;
$$;
revoke all on function app_private.session_push_trigger() from public, anon, authenticated;
drop trigger if exists push_study_session_events on public.study_sessions;
create trigger push_study_session_events after insert or update on public.study_sessions
  for each row execute function app_private.session_push_trigger();

create or replace function app_private.exam_push_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app_private.queue_push(new.student_id, 'exam_created', 'اختبار جديد',
      new.title, '/exams', 'exam:' || new.id || ':created');
  elsif old.scheduled_at is distinct from new.scheduled_at then
    perform app_private.queue_push(new.student_id, 'exam_changed', 'تغيّر موعد اختبار',
      new.title, '/exams', 'exam:' || new.id || ':changed:' || extract(epoch from new.scheduled_at)::bigint);
  elsif old.status is distinct from new.status and new.status = 'completed' then
    perform app_private.queue_push(new.student_id, 'exam_result', 'سُجلت نتيجة اختبار',
      new.title, '/exams', 'exam:' || new.id || ':result');
  end if;
  return new;
end;
$$;
revoke all on function app_private.exam_push_trigger() from public, anon, authenticated;
drop trigger if exists push_exam_events on public.exams;
create trigger push_exam_events after insert or update on public.exams
  for each row execute function app_private.exam_push_trigger();

create or replace function app_private.note_push_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare author_name text;
begin
  if new.visibility = 'shared' then
    select full_name into author_name from public.profiles where id = new.author_id;
    perform app_private.queue_push(new.student_id, 'note_created', 'ملاحظة من ' || coalesce(author_name, 'العائلة'),
      new.content, '/notes', 'note:' || new.id);
  end if;
  return new;
end;
$$;
revoke all on function app_private.note_push_trigger() from public, anon, authenticated;
drop trigger if exists push_note_events on public.notes;
create trigger push_note_events after insert on public.notes
  for each row execute function app_private.note_push_trigger();

create or replace function app_private.schedule_change_push_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_student uuid; session_title text;
begin
  select student_id, title into target_student, session_title
  from public.study_schedule where id = new.schedule_id;
  perform app_private.queue_push(target_student, 'schedule_changed', 'تغيّر موعد جلسة',
    coalesce(session_title, 'جلسة دراسة') || ' — ' || left(new.new_start_time::text, 5),
    '/schedule', 'schedule-change:' || new.id);
  return new;
end;
$$;
revoke all on function app_private.schedule_change_push_trigger() from public, anon, authenticated;
drop trigger if exists push_schedule_change_events on public.schedule_changes;
create trigger push_schedule_change_events after insert on public.schedule_changes
  for each row execute function app_private.schedule_change_push_trigger();

create or replace function app_private.push_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare cron_secret text; anon_key text; local_day date := (now() at time zone 'Asia/Baghdad')::date;
begin
  insert into public.push_events(student_id, kind, title, body, route, dedup_key)
  select s.student_id, 'session_reminder', 'جلسة دراسة قريبة',
    s.title || ' — بعد نحو 10 دقائق', '/schedule',
    'reminder:' || s.id || ':' || local_day || ':' || coalesce(change.new_start_time, s.start_time)
  from public.study_schedule s
  left join lateral (
    select c.new_start_time from public.schedule_changes c
    where c.schedule_id = s.id and c.schedule_date = local_day
    order by c.created_at desc limit 1
  ) change on true
  where s.is_active = true
    and s.day_of_week = extract(dow from local_day)::integer
    and ((local_day + coalesce(change.new_start_time, s.start_time)) at time zone 'Asia/Baghdad')
        between now() + interval '9 minutes' and now() + interval '11 minutes'
    and not exists (
      select 1 from public.study_sessions ss
      where ss.schedule_id = s.id
        and (ss.started_at at time zone 'Asia/Baghdad')::date = local_day
    )
  on conflict (dedup_key) do nothing;

  select decrypted_secret into cron_secret
  from vault.decrypted_secrets where name = 'family_push_cron_secret' limit 1;
  select decrypted_secret into anon_key
  from vault.decrypted_secrets where name = 'family_push_anon_key' limit 1;
  if cron_secret is not null and anon_key is not null then
    perform net.http_post(
      url := 'https://fubxhpmxleenpbeszesd.supabase.co/functions/v1/family-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', cron_secret,
        'Authorization', 'Bearer ' || anon_key, 'apikey', anon_key),
      body := '{"action":"send"}'::jsonb
    );
  end if;
end;
$$;
revoke all on function app_private.push_tick() from public, anon, authenticated;

select cron.schedule('family-push-every-minute', '* * * * *', 'select app_private.push_tick()');
commit;
