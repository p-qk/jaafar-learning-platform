-- شغّل هذا الملف مرة واحدة بعد الاحتفاظ بنسخة احتياطية من المشروع.
-- يضيف نطاق الطالب دون حذف أي تقدم أو جلسات موجودة.
begin;

alter table public.profiles add column if not exists linked_student_id uuid;
alter table public.profiles enable row level security;
alter table public.profiles drop constraint if exists profiles_linked_student_id_fkey;
alter table public.profiles add constraint profiles_linked_student_id_fkey
  foreign key (linked_student_id) references public.profiles(id) on delete set null;

update public.profiles set linked_student_id = id
where role = 'student' and linked_student_id is distinct from id;

update public.profiles set linked_student_id =
  (select id from public.profiles where login_id = 'jaafar')
where role = 'guardian' and linked_student_id is null;

alter table public.exams add column if not exists student_id uuid references public.profiles(id);
alter table public.notes add column if not exists student_id uuid references public.profiles(id);
alter table public.study_schedule add column if not exists student_id uuid references public.profiles(id);

update public.exams set student_id = (select id from public.profiles where login_id = 'jaafar') where student_id is null;
update public.notes set student_id = (select id from public.profiles where login_id = 'jaafar') where student_id is null;
update public.study_schedule set student_id = (select id from public.profiles where login_id = 'jaafar') where student_id is null;

alter table public.exams alter column student_id set not null;
alter table public.notes alter column student_id set not null;
alter table public.study_schedule alter column student_id set not null;

create index if not exists profiles_linked_student_id_idx on public.profiles(linked_student_id);
create index if not exists exams_student_id_idx on public.exams(student_id);
create index if not exists notes_student_id_idx on public.notes(student_id);
create index if not exists study_sessions_student_id_idx on public.study_sessions(student_id);
create index if not exists subject_completion_requests_student_id_idx on public.subject_completion_requests(student_id);

alter table public.study_schedule drop constraint if exists study_schedule_day_of_week_title_start_time_key;
create unique index if not exists study_schedule_student_day_title_time_key
  on public.study_schedule(student_id, day_of_week, title, start_time);

insert into public.study_schedule
  (student_id, day_of_week, title, description, start_time, end_time, sort_order, is_active)
select p.id, s.day_of_week, s.title, s.description, s.start_time, s.end_time, s.sort_order, s.is_active
from public.profiles p
cross join public.study_schedule s
where p.role = 'student'
  and p.id <> (select id from public.profiles where login_id = 'jaafar')
  and s.student_id = (select id from public.profiles where login_id = 'jaafar')
on conflict (student_id, day_of_week, title, start_time) do nothing;

create or replace function public.can_access_student(target_student_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active = true
      and (p.role = 'admin' or p.linked_student_id = target_student_id)
  );
$$;
revoke all on function public.can_access_student(uuid) from public, anon;
grant execute on function public.can_access_student(uuid) to authenticated;

-- لا نسمح لحساب ولي أمر بالاطلاع على حسابات العائلة الأخرى.
do $$ declare old_policy record; begin
  for old_policy in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy if exists %I on public.profiles', old_policy.policyname);
  end loop;
end $$;
create or replace function public.current_student_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select linked_student_id from public.profiles where id = (select auth.uid()) and is_active = true;
$$;
revoke all on function public.current_student_id() from public, anon;
grant execute on function public.current_student_id() to authenticated;
create policy "Scoped profiles" on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin())
       or linked_student_id = (select public.current_student_id()));

drop policy if exists "Family views progress" on public.chapter_progress;
drop policy if exists "Student creates progress" on public.chapter_progress;
drop policy if exists "Student updates own progress" on public.chapter_progress;
drop policy if exists "Guardians review progress" on public.chapter_progress;
drop policy if exists "Guardians create progress reviews" on public.chapter_progress;
create policy "Scoped progress read" on public.chapter_progress for select to authenticated
using (public.can_access_student(student_id));
create policy "Scoped progress insert" on public.chapter_progress for insert to authenticated
with check (public.can_access_student(student_id) and (
  (student_id = (select auth.uid()) and status in ('studying', 'ready_for_test'))
  or (public.is_guardian_or_admin() and status in ('passed', 'needs_review'))));
create policy "Scoped progress update" on public.chapter_progress for update to authenticated
using (public.can_access_student(student_id) and
  (public.is_guardian_or_admin() or student_id = (select auth.uid()) and status <> 'passed'))
with check (public.can_access_student(student_id) and (
  (student_id = (select auth.uid()) and status in ('studying', 'ready_for_test'))
  or public.is_guardian_or_admin()));

drop policy if exists "Family views study sessions" on public.study_sessions;
drop policy if exists "Student creates sessions" on public.study_sessions;
drop policy if exists "Student updates sessions" on public.study_sessions;
drop policy if exists "Admin updates study sessions" on public.study_sessions;
create policy "Scoped sessions read" on public.study_sessions for select to authenticated
using (public.can_access_student(student_id));
create policy "Scoped sessions insert" on public.study_sessions for insert to authenticated
with check (student_id = (select auth.uid()) and public.can_access_student(student_id));
create policy "Scoped sessions update" on public.study_sessions for update to authenticated
using (public.can_access_student(student_id) and (student_id = (select auth.uid()) or (select public.is_admin())))
with check (public.can_access_student(student_id) and (student_id = (select auth.uid()) or (select public.is_admin())));

drop policy if exists "Family views exams" on public.exams;
drop policy if exists "Guardians create exams" on public.exams;
drop policy if exists "Guardians update exams" on public.exams;
create policy "Scoped exams read" on public.exams for select to authenticated
using (public.can_access_student(student_id));
create policy "Scoped exams insert" on public.exams for insert to authenticated
with check (created_by = (select auth.uid()) and public.is_guardian_or_admin()
  and public.can_access_student(student_id));
create policy "Scoped exams update" on public.exams for update to authenticated
using (public.is_guardian_or_admin() and public.can_access_student(student_id))
with check (public.is_guardian_or_admin() and public.can_access_student(student_id));

drop policy if exists "Users view allowed notes" on public.notes;
drop policy if exists "Users create notes" on public.notes;
drop policy if exists "Authors update notes" on public.notes;
drop policy if exists "Authors delete notes" on public.notes;
create policy "Scoped notes read" on public.notes for select to authenticated
using (public.can_access_student(student_id) and (visibility = 'shared' or author_id = (select auth.uid())));
create policy "Scoped notes insert" on public.notes for insert to authenticated
with check (author_id = (select auth.uid()) and public.can_access_student(student_id)
  and (visibility = 'shared' and public.is_guardian_or_admin()
       or visibility = 'private' and student_id = (select auth.uid())));
create policy "Scoped notes update" on public.notes for update to authenticated
using (author_id = (select auth.uid()) and public.can_access_student(student_id))
with check (author_id = (select auth.uid()) and public.can_access_student(student_id)
  and (visibility = 'shared' and public.is_guardian_or_admin()
       or visibility = 'private' and student_id = (select auth.uid())));
create policy "Scoped notes delete" on public.notes for delete to authenticated
using (author_id = (select auth.uid()) and public.can_access_student(student_id));

drop policy if exists "Family views schedule" on public.study_schedule;
drop policy if exists "Admin manages schedule" on public.study_schedule;
create policy "Scoped schedule read" on public.study_schedule for select to authenticated
using (public.can_access_student(student_id));
create policy "Scoped schedule admin" on public.study_schedule for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "Family views schedule changes" on public.schedule_changes;
drop policy if exists "Student changes schedule" on public.schedule_changes;
create policy "Scoped changes read" on public.schedule_changes for select to authenticated
using (exists (select 1 from public.study_schedule s where s.id = schedule_id
  and public.can_access_student(s.student_id)));
create policy "Scoped changes insert" on public.schedule_changes for insert to authenticated
with check (changed_by = (select auth.uid()) and exists (
  select 1 from public.study_schedule s where s.id = schedule_id and s.student_id = (select auth.uid())));

drop policy if exists "Family views completion requests" on public.subject_completion_requests;
drop policy if exists "Student creates completion requests" on public.subject_completion_requests;
drop policy if exists "Guardians decide requests" on public.subject_completion_requests;
create policy "Scoped requests read" on public.subject_completion_requests for select to authenticated
using (public.can_access_student(student_id));
create policy "Scoped requests insert" on public.subject_completion_requests for insert to authenticated
with check (student_id = (select auth.uid()) and status = 'pending' and not exists (
  select 1 from public.chapters c where c.subject_id = subject_completion_requests.subject_id
    and c.is_active = true and not exists (
      select 1 from public.chapter_progress cp where cp.student_id = (select auth.uid())
        and cp.chapter_id = c.id and cp.status = 'passed')));
create policy "Scoped requests update" on public.subject_completion_requests for update to authenticated
using (public.is_guardian_or_admin() and public.can_access_student(student_id))
with check (public.is_guardian_or_admin() and public.can_access_student(student_id));

-- تعطيل أدوات تصفير لا تحدد الطالب حتى لا تمس عائلة أخرى.
revoke execute on function public.admin_reset_all_learning_data() from authenticated, public;
revoke execute on function public.admin_reset_chapter_progress(uuid) from authenticated, public;

create or replace function public.admin_reset_student_chapter_progress(
  target_student_id uuid, target_chapter_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target_subject_id uuid;
begin
  if not (select public.is_admin()) then raise exception 'هذه العملية متاحة للمدير فقط'; end if;
  select subject_id into target_subject_id from public.chapters where id = target_chapter_id;
  if target_subject_id is null then raise exception 'الفصل غير موجود'; end if;
  delete from public.subject_completion_requests
    where student_id = target_student_id and subject_id = target_subject_id;
  delete from public.chapter_progress
    where student_id = target_student_id and chapter_id = target_chapter_id;
end;
$$;
revoke all on function public.admin_reset_student_chapter_progress(uuid, uuid) from public, anon;
grant execute on function public.admin_reset_student_chapter_progress(uuid, uuid) to authenticated;

commit;

select p.login_id, p.role, p.linked_student_id,
  (select count(*) from public.chapter_progress c where c.student_id = p.id) as chapters,
  (select count(*) from public.study_sessions s where s.student_id = p.id) as sessions
from public.profiles p
where p.role = 'student'
order by p.login_id;
