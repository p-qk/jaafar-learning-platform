begin;

-- The scheduled task and the test use the same calculation and Baghdad date.
create function app_private.enqueue_session_reminders(check_at timestamptz)
returns void language sql security invoker set search_path = '' as $$
  with local_days as (
    select (check_at at time zone 'Asia/Baghdad')::date + offset_day as day
    from generate_series(-1, 1) as days(offset_day)
  ), slots as (
    select s.id, s.student_id, s.title, d.day,
      (d.day + coalesce(change.new_start_time, s.start_time)) at time zone 'Asia/Baghdad' as starts_at,
      (d.day + coalesce(change.new_end_time, s.end_time)) at time zone 'Asia/Baghdad' as ends_at
    from local_days d
    join public.study_schedule s on s.is_active and s.day_of_week = extract(dow from d.day)::integer
    join public.profiles p on p.id = s.student_id and p.is_active and p.role = 'student'
    left join lateral (
      select c.new_start_time, c.new_end_time from public.schedule_changes c
      where c.schedule_id = s.id and c.schedule_date = d.day
      order by c.created_at desc, c.id desc limit 1
    ) change on true
  )
  insert into public.push_events(student_id, kind, title, body, route, dedup_key)
  select s.student_id, notice.kind, notice.title, left(s.title || notice.suffix, 300),
    '/schedule#slot-' || s.id, notice.kind || ':' || s.id || ':' || s.day || ':' || extract(epoch from s.starts_at)::bigint
  from slots s
  cross join lateral (
    select 'session_reminder', 'جلسة دراسة قريبة', ' — بعد نحو 10 دقائق'
      where s.starts_at > check_at and s.starts_at <= check_at + interval '10 minutes'
    union all
    select 'session_late', 'حان وقت جلسة الدراسة', ' — مرّت 10 دقائق على موعدها. ابدأ الآن أو غيّر موعدها من الجدول.'
      where s.starts_at <= check_at - interval '10 minutes'
        and s.starts_at > check_at - interval '20 minutes'
  ) notice(kind, title, suffix)
  where not exists (
    select 1 from public.study_sessions ss
    where ss.student_id = s.student_id and ss.status in ('active', 'completed')
      and (
        (ss.schedule_id = s.id and (ss.started_at at time zone 'Asia/Baghdad')::date = s.day)
        or (ss.schedule_id is null and ss.started_at >= s.starts_at - interval '5 minutes'
          and ss.started_at < greatest(s.ends_at, s.starts_at + interval '10 minutes'))
      )
  )
  on conflict (dedup_key) do nothing;
$$;
revoke all on function app_private.enqueue_session_reminders(timestamptz) from public, anon, authenticated;

create or replace function app_private.push_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare
  cron_secret text;
  anon_key text;
begin
  perform app_private.enqueue_session_reminders(now());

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

create or replace function app_private.exam_push_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform app_private.queue_push(new.student_id, 'exam_created', 'اختبار جديد',
      new.title, '/exams', 'exam:' || new.id || ':created');
  elsif new.status = 'completed' and (
    old.status is distinct from new.status or old.evaluated_at is distinct from new.evaluated_at
  ) then
    perform app_private.queue_push(new.student_id, 'exam_result', 'سُجلت نتيجة اختبار',
      new.title, '/exams#result-' || new.id, 'exam:' || new.id || ':result:' || coalesce(new.evaluated_at::text, 'initial'));
  elsif old.scheduled_at is distinct from new.scheduled_at then
    perform app_private.queue_push(new.student_id, 'exam_changed', 'تغيّر موعد اختبار',
      new.title, '/exams', 'exam:' || new.id || ':changed:' || extract(epoch from new.scheduled_at)::bigint);
  end if;
  return new;
end;
$$;

commit;
