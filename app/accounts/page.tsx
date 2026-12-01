"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, Clock3, MessageSquareText, Pencil, Plus, RefreshCw, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import CatWait from "../cat-wait";
import SectionMenu from "../section-menu";
import styles from "./accounts.module.css";

type Profile = {
  id: string;
  login_id: string;
  full_name: string;
  role: "student" | "guardian" | "admin";
  relationship: "self" | "brother" | "father" | "mother" | "sister";
  is_active: boolean;
  linked_student_id: string | null;
};

const relationshipNames: Record<Profile["relationship"], string> = {
  self: "التلميذ نفسه", brother: "أخ", father: "أب", mother: "أم", sister: "أخت",
};

export default function AccountsPage() {
  const router = useRouter();
  const [currentProfile, setCurrentProfile] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activity, setActivity] = useState<Record<string, { chapters: number | null; sessions: number | null }>>({});
  const [editing, setEditing] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<"student" | "guardian">("guardian");
  const [relationship, setRelationship] = useState<Profile["relationship"]>("father");
  const [linkedStudentId, setLinkedStudentId] = useState("");
  const [filter, setFilter] = useState("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function initialize() {
    const raw = localStorage.getItem("jaafar-learning-session");
    if (!raw) return void (window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
    const saved = JSON.parse(raw);
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: saved.accessToken, refresh_token: saved.refreshToken,
    });
    if (sessionError) return void (window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return void (window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
    const { data: me } = await supabase.from("profiles").select("*").eq("id", user.id).single();
    if (!me || me.role !== "admin" || !me.is_active) {
      return void (window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`);
    }
    setCurrentProfile(me);
    const { data, error } = await supabase.from("profiles")
      .select("id, login_id, full_name, role, relationship, is_active, linked_student_id")
      .order("full_name");
    if (error) setMessage(`تعذر تحميل الحسابات: ${error.message}`);
    else {
      setProfiles(data ?? []);
      const counts = await Promise.all((data ?? []).filter((item) => item.role === "student").map(async (student) => {
        const [chapters, sessions] = await Promise.all([
          supabase.from("chapter_progress").select("id", { count: "exact", head: true }).eq("student_id", student.id),
          supabase.from("study_sessions").select("id", { count: "exact", head: true }).eq("student_id", student.id),
        ]);
        return { id: student.id, chapters: chapters.error ? null : chapters.count, sessions: sessions.error ? null : sessions.count };
      }));
      setActivity(Object.fromEntries(counts.map((item) => [item.id, item])));
    }
    setLoading(false);
  }

  useEffect(() => { void initialize(); }, []);

  const students = useMemo(() => profiles.filter((item) => item.role === "student"), [profiles]);
  const guardianCount = profiles.filter((item) => item.role === "guardian").length;
  const activeCount = profiles.filter((item) => item.is_active).length;
  const studentById = useMemo(() => new Map(students.map((item) => [item.id, item])), [students]);
  const unlinkedGuardians = profiles.filter((item) => item.role === "guardian" && !studentById.has(item.linked_student_id ?? ""));
  const visibleStudents = students.filter((item) =>
    !filter || `${item.full_name} ${item.login_id}`.toLowerCase().includes(filter.toLowerCase())
  );

  function resetForm(nextRole: "student" | "guardian" = "guardian") {
    setEditing(null); setFullName(""); setLoginId(""); setPin("");
    setRole(nextRole); setRelationship(nextRole === "student" ? "self" : "father");
    setLinkedStudentId(""); setMessage("");
  }

  function beginEdit(profile: Profile) {
    setEditing(profile); setFullName(profile.full_name); setLoginId(profile.login_id);
    setPin(""); setRole(profile.role === "student" ? "student" : "guardian");
    setRelationship(profile.relationship); setLinkedStudentId(profile.linked_student_id ?? "");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openStudentSection(studentId: string, route: string) {
    localStorage.setItem("jaafar-learning-selected-student", studentId);
    router.push(route);
  }

  async function callAdminFunction(payload: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("انتهت جلسة الدخول.");
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/admin-users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "تعذر تنفيذ العملية.");
  }

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = fullName.trim();
    const cleanId = loginId.trim().toLowerCase();
    if (!cleanName || !/^[a-z0-9_]{3,30}$/.test(cleanId)) {
      setMessage("اكتب اسمًا واضحًا ومعرّفًا إنجليزيًا من 3 إلى 30 حرفًا.");
      return;
    }
    if ((!editing || pin) && !/^\d{6}$/.test(pin)) {
      setMessage("رمز PIN يجب أن يتكون من 6 أرقام.");
      return;
    }
    const target = studentById.get(linkedStudentId);
    if (role === "guardian" && (!target || !target.is_active)) {
      setMessage("اختر تلميذًا فعّالًا لولي الأمر.");
      return;
    }
    if (editing?.role === "admin") {
      setMessage("تعديل حساب المدير غير متاح من هذا النموذج.");
      return;
    }
    const roleDescription = role === "student"
      ? "تلميذ مستقل؛ يبدأ تقدمه من الصفر"
      : `ولي أمر (${relationshipNames[relationship]}) يتابع ${target?.full_name}`;
    const movedFamily = editing?.role === "guardian" && editing.linked_student_id !== linkedStudentId;
    const warning = movedFamily
      ? `\n\nتنبيه: سيتوقف هذا الحساب عن رؤية بيانات ${studentById.get(editing.linked_student_id ?? "")?.full_name ?? "التلميذ السابق"} وسيبدأ بمتابعة ${target?.full_name}.`
      : "";
    if (!window.confirm(`${editing ? "حفظ تعديل" : "إنشاء"} الحساب؟\n\nالاسم: ${cleanName}\nID: ${cleanId}\nالنوع: ${roleDescription}${warning}`)) return;

    setSaving(true); setMessage("");
    try {
      await callAdminFunction({
        action: editing ? "update" : "create", userId: editing?.id,
        fullName: cleanName, loginId: cleanId, pin,
        role, relationship: role === "student" ? "self" : relationship,
        linkedStudentId: role === "guardian" ? linkedStudentId : null,
      });
      resetForm();
      await initialize();
      setMessage(`تم ${editing ? "تعديل" : "إنشاء"} حساب ${cleanName} بنجاح.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "حدث خطأ أثناء حفظ الحساب.");
    } finally { setSaving(false); }
  }

  async function toggleAccount(profile: Profile) {
    const verb = profile.is_active ? "تعطيل" : "تفعيل";
    const note = profile.role === "student" && profile.is_active
      ? "\nسيمنع التعطيل دخول التلميذ، لكن تقدمه وجلساته لن تُحذف." : "";
    if (!window.confirm(`${verb} حساب ${profile.full_name} (ID: ${profile.login_id})؟${note}`)) return;
    setMessage("");
    try {
      await callAdminFunction({ action: "toggle", userId: profile.id, isActive: !profile.is_active });
      await initialize();
      setMessage(`تم ${verb} حساب ${profile.full_name}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تغيير حالة الحساب.");
    }
  }

  if (loading) return <main className={styles.loading} role="status"><CatWait /><p>جارٍ تحميل الحسابات...</p></main>;

  return <main className={styles.page} dir="rtl" data-study-page="accounts">
    <header className={styles.header}>
      <div><div className="section-nav"><Link href="/" className={styles.back}><ArrowRight size={18} />الرئيسية</Link><SectionMenu isAdmin /></div>
        <h1>إدارة العائلات والحسابات</h1>
        <p>إضافة التلاميذ وأولياء الأمور وإدارة حسابات كل عائلة.</p>
      </div>
      <span><ShieldCheck size={18} /> {currentProfile?.full_name}</span>
    </header>

    <section className={styles.summary} data-motion-list="volumes">
      <div><strong>{students.length}</strong><span>تلاميذ</span></div>
      <div><strong>{guardianCount}</strong><span>أولياء أمور</span></div>
      <div><strong>{activeCount}</strong><span>حسابات فعّالة</span></div>
    </section>

    {message && <p className={styles.message} role="status">{message}</p>}

    <form className={styles.form} onSubmit={saveAccount}>
      <div className={styles.formHeading}><Plus /><div>
        <h2>{editing ? `تعديل حساب ${editing.full_name}` : "إضافة حساب جديد"}</h2>
        <p>افحص نوع الحساب والطالب المرتبط به قبل الحفظ.</p>
      </div></div>
      {!editing && <div className={styles.rolePicker} aria-label="نوع الحساب">
        <button type="button" className={role === "student" ? styles.chosen : ""} onClick={() => resetForm("student")}>تلميذ جديد</button>
        <button type="button" className={role === "guardian" ? styles.chosen : ""} onClick={() => resetForm("guardian")}>ولي أمر</button>
      </div>}
      <div className={styles.formGrid}>
        <label>الاسم الكامل<input value={fullName} onChange={(event) => setFullName(event.target.value)} required /></label>
        <label>معرّف الدخول ID<input dir="ltr" value={loginId} onChange={(event) => setLoginId(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="مثال: student_2" required /></label>
        <label>رمز PIN من 6 أرقام<input dir="ltr" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} required={!editing} placeholder={editing ? "اتركه فارغًا دون تغيير" : "6 أرقام"} /></label>
        {role === "guardian" && <>
          <label>صلة القرابة<select value={relationship} onChange={(event) => setRelationship(event.target.value as Profile["relationship"])}>
            <option value="father">أب</option><option value="mother">أم</option><option value="brother">أخ</option><option value="sister">أخت</option>
          </select></label>
          <label>التلميذ الذي يتابعه ولي الأمر<select value={linkedStudentId} onChange={(event) => setLinkedStudentId(event.target.value)} required>
            <option value="">اختر التلميذ أولًا</option>
            {students.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.full_name} — {item.login_id}</option>)}
          </select></label>
        </>}
      </div>
      <div className={styles.preview}><strong>مراجعة قبل الحفظ</strong><span>
        {role === "student" ? "سيُنشأ حساب تلميذ بتقدم مستقل." :
          targetDescription(studentById.get(linkedStudentId), relationship)}
      </span></div>
      <div className={styles.formActions}>
        <button type="submit" disabled={saving}>{saving ? "جارٍ الحفظ..." : editing ? "حفظ التعديل" : "إنشاء الحساب"}</button>
        {editing && <button type="button" onClick={() => resetForm()}>إلغاء التعديل</button>}
      </div>
    </form>

    <section className={styles.list} data-motion-panel>
      <div className={styles.listHeading}><div><h2>العائلات</h2><p>اضغط على اسم التلميذ لعرض حسابه وعائلته</p></div>
        <div className={styles.listTools}><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="ابحث باسم التلميذ أو ID" aria-label="بحث عن تلميذ" />
          <button type="button" onClick={() => void initialize()}><RefreshCw size={16} />تحديث</button></div>
      </div>
      {visibleStudents.map((student) => {
        const guardians = profiles.filter((item) => item.role === "guardian" && item.linked_student_id === student.id);
        const expanded = expandedStudentId === student.id;
        return <div className={styles.familyCard} key={student.id}>
          <button type="button" className={styles.familyToggle} aria-expanded={expanded} onClick={() => setExpandedStudentId(expanded ? null : student.id)}>
            <span className={styles.avatar}>{student.full_name.charAt(0)}</span>
            <span className={styles.studentSummary}><strong>{student.full_name}</strong><small dir="ltr">ID: {student.login_id}</small><span>{guardians.length} أولياء أمور • {activity[student.id]?.chapters ?? "—"} سجل فصل • {activity[student.id]?.sessions ?? "—"} جلسة</span></span>
            <span className={student.is_active ? styles.activeBadge : styles.inactiveBadge}>{student.is_active ? "فعّال" : "معطّل"}</span>
            <ChevronDown size={20} className={expanded ? styles.chevronOpen : styles.chevron} />
          </button>
          {expanded && <div className={styles.familyDetails}>
            <div className={styles.studentControls}><strong>حساب التلميذ</strong><div className={styles.actions}><button type="button" onClick={() => beginEdit(student)}><Pencil size={16} />تعديل</button>
              <button type="button" onClick={() => toggleAccount(student)}>{student.is_active ? <UserX size={16} /> : <UserCheck size={16} />}{student.is_active ? "تعطيل" : "تفعيل"}</button></div>
            </div>
            <div className={styles.familyLinks}>
              {([["/subjects", BookOpen, "المواد والتقدم"], ["/sessions", Clock3, "الجلسات"], ["/exams", ClipboardCheck, "الاختبارات"], ["/notes", MessageSquareText, "الملاحظات"], ["/schedule", CalendarDays, "الجدول"]] as const).map(([route, Icon, label]) =>
                <button key={route} type="button" onClick={() => openStudentSection(student.id, route)}><Icon size={16} />{label}</button>)}
            </div>
          <div className={styles.guardians} data-motion-list="ledger">
            {guardians.length === 0 ? <p className={styles.empty}>لم يُضف ولي أمر لهذا التلميذ بعد.</p> :
              guardians.map((guardian) => <div className={styles.guardianRow} key={guardian.id}>
                <span><Users size={18} /></span><div><strong>{guardian.full_name}</strong><small>{relationshipNames[guardian.relationship]} • ID: {guardian.login_id}</small></div>
                <span className={guardian.is_active ? styles.activeBadge : styles.inactiveBadge}>{guardian.is_active ? "فعّال" : "معطّل"}</span>
                <div className={styles.actions}><button type="button" onClick={() => beginEdit(guardian)}><Pencil size={16} />تعديل</button>
                  <button type="button" onClick={() => toggleAccount(guardian)}>{guardian.is_active ? <UserX size={16} /> : <UserCheck size={16} />}{guardian.is_active ? "تعطيل" : "تفعيل"}</button></div>
              </div>)}
          </div>
          </div>}
        </div>;
      })}
      {visibleStudents.length === 0 && <p className={styles.empty}>لا توجد نتائج مطابقة.</p>}
      {unlinkedGuardians.length > 0 && <div className={styles.unlinked}>
        <h3>حسابات تحتاج ربطًا بتلميذ</h3>
        <p>هذه الحسابات لا تظهر ضمن عائلة. افتح تعديل الحساب واختر التلميذ الصحيح.</p>
        {unlinkedGuardians.map((guardian) => <div className={styles.unlinkedRow} key={guardian.id}>
          <span><strong>{guardian.full_name}</strong> — ID: {guardian.login_id}</span>
          <button type="button" onClick={() => beginEdit(guardian)}><Pencil size={16} />ربط الحساب</button>
        </div>)}
      </div>}
    </section>
  </main>;
}

function targetDescription(student: Profile | undefined, relationship: Profile["relationship"]) {
  return student
    ? `حساب ${relationshipNames[relationship]} مرتبط بالتلميذ ${student.full_name} فقط.`
    : "اختر التلميذ لربط ولي الأمر بعائلته.";
}
