-- فحص للقراءة فقط. شغّله في SQL Editor للتحقق من حالة قاعدة البيانات المنشورة.
-- النتيجة السليمة: issues = 0 في كل صف. لا يحذف أو يغيّر أي بيانات.
with checks as (
  select 'student_links' as check_name, count(*)::bigint as issues
  from public.profiles where role = 'student' and linked_student_id is distinct from id
  union all
  select 'guardian_links', count(*)::bigint
  from public.profiles g left join public.profiles s on s.id = g.linked_student_id and s.role = 'student'
  where g.role = 'guardian' and s.id is null
  union all
  select 'progress_student_ids', count(*)::bigint
  from public.chapter_progress x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'sessions_student_ids', count(*)::bigint
  from public.study_sessions x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'exams_student_ids', count(*)::bigint
  from public.exams x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'notes_student_ids', count(*)::bigint
  from public.notes x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'schedule_student_ids', count(*)::bigint
  from public.study_schedule x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'requests_student_ids', count(*)::bigint
  from public.subject_completion_requests x left join public.profiles s on s.id = x.student_id and s.role = 'student'
  where s.id is null
  union all
  select 'rls_disabled', count(*)::bigint
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in
    ('profiles', 'chapter_progress', 'study_sessions', 'exams', 'notes', 'study_schedule', 'schedule_changes', 'subject_completion_requests')
    and not c.relrowsecurity
  union all
  select 'unexpected_data_policies', count(*)::bigint
  from pg_policies
  where schemaname = 'public' and tablename in
    ('chapter_progress', 'study_sessions', 'exams', 'notes', 'study_schedule', 'schedule_changes', 'subject_completion_requests')
    and policyname not like 'Scoped %'
  union all
  select 'missing_scoped_read_policies', count(*)::bigint
  from (values
    ('profiles', 'Scoped profiles'),
    ('chapter_progress', 'Scoped progress read'),
    ('study_sessions', 'Scoped sessions read'),
    ('exams', 'Scoped exams read'),
    ('notes', 'Scoped notes read'),
    ('study_schedule', 'Scoped schedule read'),
    ('schedule_changes', 'Scoped changes read'),
    ('subject_completion_requests', 'Scoped requests read')
  ) as required(table_name, policy_name)
  where not exists (
    select 1 from pg_policies p
    where p.schemaname = 'public' and p.tablename = required.table_name
      and p.policyname = required.policy_name
  )
  union all
  select 'profile_write_policies', count(*)::bigint
  from pg_policies
  where schemaname = 'public' and tablename = 'profiles' and cmd <> 'SELECT'
  union all
  select 'unexpected_profile_policies', count(*)::bigint
  from pg_policies
  where schemaname = 'public' and tablename = 'profiles' and policyname <> 'Scoped profiles'
  union all
  select 'global_reset_executable', case when has_function_privilege('authenticated', 'public.admin_reset_all_learning_data()', 'EXECUTE') then 1 else 0 end::bigint
)
select check_name, issues, case when issues = 0 then 'OK' else 'REVIEW' end as result
from checks order by check_name;
