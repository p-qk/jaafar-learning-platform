-- يسمح بجلسة نشطة واحدة لكل تلميذ، مع جلسات متزامنة لتلاميذ مختلفين.
create unique index if not exists study_sessions_one_active_per_student
  on public.study_sessions (student_id)
  where status = 'active';

-- يستطيع المدير حذف الملاحظات المشتركة المعروضة له من أي فرد في العائلة.
-- تبقى ملاحظات التلميذ الخاصة غير مرئية للآخرين حسب سياسة القراءة القائمة.
drop policy if exists "Scoped notes delete" on public.notes;
create policy "Scoped notes delete" on public.notes for delete to authenticated
using (
  public.can_access_student(student_id)
  and (author_id = (select auth.uid()) or (select public.is_admin()))
);
