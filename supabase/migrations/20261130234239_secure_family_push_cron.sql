-- تحديث اعتماد مهمة التذكير دون إعادة تهيئة الإضافات أو تغيير بيانات المستخدمين.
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
