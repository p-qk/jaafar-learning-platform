"use client";

import {
  Bell, BookOpen, CalendarDays, CheckCircle2, ChevronLeft, ClipboardCheck,
  Clock3, GraduationCap, LogOut, Menu, MessageSquareText, Play, ShieldCheck,
  Settings2, Sparkles, Users, X,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";
import { getStudentContext, selectStudent, StudentProfile } from "../lib/student-context";
import { detachForeignPhoneSubscription, removePhoneSubscription } from "./phone-notifications";
import NotificationNudge from "./notification-nudge";
import PlatformCat from "./platform-cat";
import CatHero from "./cat-hero";
import CatWait from "./cat-wait";
import { loginCurtainEvent } from "./platform-curtain";
import { applyTheme, ThemeId } from "../lib/theme";
import { studyDateKey, studyWeekday } from "../lib/study-date";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const INTERNAL_DOMAIN = "jaafar-learning.local";
const STORAGE_KEY = "jaafar-learning-session";

type Profile = { id: string; login_id: string; full_name: string; role: "student" | "guardian" | "admin"; relationship: "self" | "brother" | "father" | "mother" | "sister"; linked_student_id: string | null; is_active: boolean; theme: ThemeId };
type StoredSession = { accessToken: string; refreshToken: string; userId: string };
type Subject = { id: string; name: string; color: string };
type Chapter = { id: string; subject_id: string; title: string };
type Progress = { chapter_id: string; status: "studying" | "ready_for_test" | "passed" | "needs_review" };
type Schedule = { id: string; title: string; start_time: string; end_time: string; sort_order: number };
type ScheduleChange = { schedule_id: string; new_start_time: string; new_end_time: string; created_at: string };
type StudySession = { id: string; schedule_id: string | null; subject_id: string | null; chapter_id: string | null; status: "active" | "completed" | "cancelled"; started_at: string; ended_at: string | null; duration_seconds: number; paused_at: string | null; pause_reason: string | null; total_paused_seconds: number };
type Exam = { id: string; subject_id: string; title: string; scheduled_at: string; status: "scheduled" | "completed" | "cancelled" };
type ExamResult = Pick<Exam, "id" | "title">;
type Note = { id: string; author_id: string; content: string; created_at: string };

const roleLabels: Record<Profile["role"], string> = { student: "حساب التلميذ", guardian: "حساب ولي أمر", admin: "المدير" };
const relationshipLabels: Record<Profile["relationship"], string> = { self: "", brother: "أخي", father: "أبي", mother: "أمي", sister: "أختي" };
const dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return new Intl.DateTimeFormat("ar-IQ", { hour: "numeric", minute: "2-digit" }).format(new Date(2000, 0, 1, hours, minutes));
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours} س ${minutes} د` : `${minutes} د`;
}

async function loadProfile(accessToken: string, userId: string): Promise<Profile> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id,login_id,full_name,role,relationship,linked_student_id,is_active,theme&id=eq.${encodeURIComponent(userId)}&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error("PROFILE_REQUEST_FAILED");
  const rows = (await response.json()) as Profile[];
  if (!rows[0]) throw new Error("PROFILE_NOT_FOUND");
  if (!rows[0].is_active) throw new Error("ACCOUNT_DISABLED");
  return rows[0];
}

function BrandMark() {
  return <div className="brand-lockup"><span className="brand-mark"><GraduationCap /></span><span><strong>المنصة التعليمية</strong><small>رحلة التعلم نحو التفوق</small></span></div>;
}

function LoginScreen({ onLogin }: { onLogin: (profile: Profile) => void }) {
  const [loginId, setLoginId] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const normalizedId = loginId.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(normalizedId)) return setError("اكتب معرّف الدخول ID بحروف إنجليزية وأرقام.");
    if (!/^\d{6}$/.test(pin)) return setError("رمز PIN يجب أن يتكون من 6 أرقام");
    setLoading(true);
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: `${normalizedId}@${INTERNAL_DOMAIN}`, password: pin }),
      });
      if (!response.ok) throw new Error("INVALID_CREDENTIALS");
      const data = await response.json();
      const session: StoredSession = { accessToken: data.access_token, refreshToken: data.refresh_token, userId: data.user.id };
      const nextProfile = await loadProfile(session.accessToken, session.userId);
      await detachForeignPhoneSubscription(nextProfile.id);
      applyTheme(nextProfile.theme);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      onLogin(nextProfile);
    } catch (error) { setError(error instanceof Error && error.message === "ACCOUNT_DISABLED" ? "هذا الحساب معطّل. تواصل مع مدير المنصة." : "المعرّف أو رمز PIN غير صحيح. حاول مرة أخرى."); }
    finally { setLoading(false); }
  }

  return <main className="login-page" dir="rtl">
    <div className="login-atmosphere" aria-hidden="true" />
    <section className="login-intro"><BrandMark /><div className="intro-copy"><span className="eyebrow"><Sparkles size={16} /> تنظيم، متابعة، إنجاز</span><h1>كل خطوة دراسية<br />تصنع فرقًا.</h1><p>مكان واحد يجمع جلسات الدراسة، اختبارات العائلة، الملاحظات، وتقدم المواد والفصول.</p></div><div className="feature-row"><span><Clock3 /> جلسات مباشرة</span><span><ClipboardCheck /> اختبارات ومتابعة</span><span><ShieldCheck /> عائلي وآمن</span></div></section>
    <section className="login-panel-wrap">
      <form className="login-card" onSubmit={submit} aria-busy={loading}>
        <div className="mobile-brand"><BrandMark /></div>
        <div className="login-card-head">
          <span className="login-icon"><BookOpen /></span>
          <div><p>مرحبًا بك</p><h2>سجّل الدخول إلى المنصة</h2></div>
        </div>
        <div className="login-id-field">
          <PlatformCat pose="perched" className="login-cat" />
          <label htmlFor="login-id">معرّف الدخول ID</label>
          <div className="input-shell" dir="ltr">
            <input id="login-id" value={loginId} onChange={(event) => setLoginId(event.target.value)} placeholder="ID" autoComplete="username" spellCheck={false} />
          </div>
        </div>
        <label htmlFor="pin">رمز PIN</label>
        <div className="input-shell" dir="ltr">
          <input id="pin" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="••••••" autoComplete="current-password" />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary-button" type="submit" disabled={loading} aria-busy={loading}>
          {loading ? <><CatWait compact /> جارٍ تسجيل الدخول</> : <>دخول إلى المنصة <ChevronLeft size={19} /></>}
        </button>
      </form>
    </section>
  </main>;
}

function Dashboard({ profile, onLogout }: { profile: Profile; onLogout: () => void }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(new Date());
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [studentId, setStudentId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [schedule, setSchedule] = useState<Schedule[]>([]);
  const [scheduleChanges, setScheduleChanges] = useState<ScheduleChange[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examsAvailable, setExamsAvailable] = useState(false);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const todayKey = studyDateKey(now);
  const weekday = studyWeekday(todayKey);

  async function initializeDashboard() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as StoredSession;
    await supabase.auth.setSession({ access_token: saved.accessToken, refresh_token: saved.refreshToken });
    const context = await getStudentContext(profile);
    const targetId = context.studentId;
    setStudents(context.students);
    setStudentId(targetId);
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const results = await Promise.all([
      supabase.from("profiles").select("id, login_id, full_name, role, relationship, linked_student_id").eq("is_active", true),
      supabase.from("subjects").select("id, name, color").eq("is_active", true).order("sort_order"),
      supabase.from("chapters").select("id, subject_id, title").eq("is_active", true).order("sort_order"),
      supabase.from("chapter_progress").select("chapter_id, status").eq("student_id", targetId),
      supabase.from("study_schedule").select("id, title, start_time, end_time, sort_order").eq("student_id", targetId).eq("is_active", true).eq("day_of_week", weekday).order("sort_order"),
      supabase.from("schedule_changes").select("schedule_id, new_start_time, new_end_time, created_at").eq("schedule_date", todayKey).order("created_at", { ascending: false }),
      supabase.from("study_sessions").select("id, schedule_id, subject_id, chapter_id, status, started_at, ended_at, duration_seconds, paused_at, pause_reason, total_paused_seconds").eq("student_id", targetId).gte("started_at", weekAgo.toISOString()).order("started_at", { ascending: false }),
      supabase.from("exams").select("id, subject_id, title, scheduled_at, status").eq("student_id", targetId).eq("status", "scheduled").gte("scheduled_at", new Date().toISOString()).order("scheduled_at").limit(10),
      supabase.from("notes").select("id, author_id, content, created_at").eq("student_id", targetId).eq("visibility", "shared").order("created_at", { ascending: false }).limit(4),
      supabase.from("exams").select("id, title").eq("student_id", targetId).eq("status", "completed").order("evaluated_at", { ascending: false, nullsFirst: false }).limit(3),
    ]);
    setProfiles(((results[0].data as Profile[]) ?? []).filter((item) => item.role === "admin" || item.linked_student_id === targetId)); setSubjects(results[1].data ?? []); setChapters(results[2].data ?? []);
    setProgress(results[3].data ?? []); setSchedule(results[4].data ?? []); setScheduleChanges(results[5].data ?? []);
    setSessions(results[6].data ?? []); setExams(results[7].data ?? []); setNotes(results[8].data ?? []);
    setExamResults(results[9].data ?? []); setExamsAvailable(!results[7].error); setLoading(false);
  }

  useEffect(() => {
    initializeDashboard();
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const channel = supabase.channel("dashboard-live-data")
      .on("postgres_changes", { event: "*", schema: "public", table: "chapter_progress" }, initializeDashboard)
      .on("postgres_changes", { event: "*", schema: "public", table: "schedule_changes" }, initializeDashboard)
      .on("postgres_changes", { event: "*", schema: "public", table: "study_sessions" }, initializeDashboard)
      .on("postgres_changes", { event: "*", schema: "public", table: "exams" }, initializeDashboard)
      .on("postgres_changes", { event: "*", schema: "public", table: "notes" }, initializeDashboard).subscribe();
    return () => { window.clearInterval(timer); supabase.removeChannel(channel); };
  }, [todayKey]);

  useEffect(() => {
    if (!notificationsOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!notificationsRef.current?.contains(event.target as Node)) setNotificationsOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [notificationsOpen]);

  const profileById = useMemo(() => new Map(profiles.map((item) => [item.id, item])), [profiles]);
  const subjectById = useMemo(() => new Map(subjects.map((item) => [item.id, item])), [subjects]);
  const chapterById = useMemo(() => new Map(chapters.map((item) => [item.id, item])), [chapters]);
  const changeBySchedule = useMemo(() => { const map = new Map<string, ScheduleChange>(); scheduleChanges.forEach((item) => { if (!map.has(item.schedule_id)) map.set(item.schedule_id, item); }); return map; }, [scheduleChanges]);
  const activeSession = sessions.find((item) => item.status === "active");
  const studentName = profiles.find((item) => item.id === studentId)?.full_name ?? "التلميذ";
  const elapsed = activeSession ? Math.max(0, Math.floor(((activeSession.paused_at ? new Date(activeSession.paused_at).getTime() : now.getTime()) - new Date(activeSession.started_at).getTime()) / 1000) - (activeSession.total_paused_seconds ?? 0)) : 0;
  const studiedSeconds = sessions.filter((item) => item.status === "completed").reduce((sum, item) => sum + item.duration_seconds, 0);
  const passedCount = progress.filter((item) => item.status === "passed").length;
  const readyCount = progress.filter((item) => item.status === "ready_for_test").length;
  const percentage = chapters.length ? Math.round((passedCount / chapters.length) * 100) : 0;
  const upcomingExams = exams.filter((exam) => Date.parse(exam.scheduled_at) >= now.getTime());
  const nextExam = upcomingExams[0];
  const latestResult = examResults[0];
  const completedToday = sessions.find((item) => item.status === "completed" && item.ended_at && studyDateKey(new Date(item.ended_at)) === todayKey);
  const changedToday = schedule.find((item) => changeBySchedule.has(item.id));
  const lateSlot = profile.role === "student" ? schedule.find((item) => {
    const change = changeBySchedule.get(item.id);
    const start = Date.parse(`${todayKey}T${change?.new_start_time ?? item.start_time}+03:00`);
    const end = Date.parse(`${todayKey}T${change?.new_end_time ?? item.end_time}+03:00`);
    if (now.getTime() - start < 600_000 || now.getTime() >= Math.max(end, start + 1_200_000)) return false;
    return !sessions.some((session) => {
      if (session.status === "cancelled") return false;
      const started = Date.parse(session.started_at);
      return session.schedule_id === item.id && studyDateKey(new Date(started)) === todayKey
        || session.schedule_id === null && started >= start - 300_000 && started < Math.max(end, start + 600_000);
    });
  }) : undefined;
  const notifications = [
    ...examResults.map((result) => ({ id: result.id, text: `نتيجة اختبار: ${result.title}`, route: `/exams#result-${result.id}` })),
    ...(lateSlot ? [{ id: `late-${lateSlot.id}`, text: `تأخرت بداية ${lateSlot.title}. ابدأها أو غيّر موعدها.`, route: `/schedule#slot-${lateSlot.id}` }] : []),
    ...(activeSession ? [{ id: activeSession.id, text: activeSession.paused_at ? `جلسة ${studentName} متوقفة مؤقتًا: ${activeSession.pause_reason ?? "دون سبب"}` : `${studentName} يدرس الآن: ${subjectById.get(activeSession.subject_id ?? "")?.name ?? "جلسة دراسة"}`, route: "/sessions" }] : []),
    ...(completedToday ? [{ id: completedToday.id, text: `أنهى ${studentName} جلسة دراسة`, route: "/sessions" }] : []),
    ...(changedToday ? [{ id: changedToday.id, text: `تغيّر موعد ${changedToday.title}`, route: `/schedule#slot-${changedToday.id}` }] : []),
    ...(nextExam ? [{ id: nextExam.id, text: `اختبار قادم: ${nextExam.title}`, route: "/exams" }] : []),
    ...(readyCount ? [{ id: "ready", text: `${readyCount} فصل بانتظار الاختبار`, route: "/subjects" }] : []),
    ...notes.slice(0, 2).map((note) => ({ id: note.id, text: `ملاحظة من ${profileById.get(note.author_id)?.full_name ?? "العائلة"}`, route: "/notes" })),
  ];
  const navItems = [
    ["الرئيسية", Sparkles, "/"], ["المواد والفصول", BookOpen, "/subjects"], ["جلسات الدراسة", Clock3, "/sessions"],
    ["الجدول الدراسي", CalendarDays, "/schedule"], ["الاختبارات", ClipboardCheck, "/exams"], ["الملاحظات", MessageSquareText, "/notes"],
    ["الإعدادات", Settings2, "/settings"],
    ...(profile.role === "admin" ? [["إدارة الحسابات", Users, "/accounts"]] : []),
  ] as [string, typeof Sparkles, string][];
  const dateLabel = new Intl.DateTimeFormat("ar-IQ", {
    timeZone: "Asia/Baghdad", weekday: "long", day: "numeric", month: "long",
  }).format(now);

  return <main className="app-shell" dir="rtl">
    <aside id="dashboard-sidebar" className={menuOpen ? "sidebar sidebar-open" : "sidebar"}><div className="sidebar-brand"><BrandMark /></div><button className="sidebar-close" aria-label="إغلاق القائمة الرئيسية" onClick={() => setMenuOpen(false)}><X /></button><nav>{navItems.map(([label, Icon, route]) => <button key={label} className={route === "/" ? "nav-item nav-active" : "nav-item"} onClick={() => router.push(route)}><Icon size={20} />{label}</button>)}</nav><div className="sidebar-user"><span className="avatar">{profile.full_name.charAt(0)}</span><div><strong>{profile.full_name}</strong><small>{roleLabels[profile.role]}</small></div><button aria-label="تسجيل الخروج" onClick={onLogout}><LogOut size={18} /></button></div></aside>
    {menuOpen && <button className="menu-backdrop" onClick={() => setMenuOpen(false)} />}
    <section className="main-area"><header className="topbar"><button className="menu-button" aria-label="فتح القائمة الرئيسية" aria-controls="dashboard-sidebar" aria-expanded={menuOpen} onClick={() => { setNotificationsOpen(false); setMenuOpen(true); }}><Menu /></button><div><p>{dateLabel}</p><h1>أهلًا، {profile.full_name.split(" ")[0]} 👋</h1>{profile.role === "admin" && <label>متابعة التلميذ: <select value={studentId} onChange={(event) => selectStudent(event.target.value)}>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></label>}</div><div className="notifications-wrap" ref={notificationsRef}><button className="notification-button" onClick={() => { setMenuOpen(false); setNotificationsOpen((value) => !value); }} aria-expanded={notificationsOpen} aria-label="الإشعارات"><Bell />{notifications.length > 0 && <span />}</button>{notificationsOpen && <div className="notifications-panel"><strong>الإشعارات</strong>{notifications.length === 0 ? <p>لا توجد إشعارات جديدة.</p> : notifications.map((item) => <button key={item.id} onClick={() => { setNotificationsOpen(false); router.push(item.route); }}>{item.text}<ChevronLeft size={15} /></button>)}</div>}</div></header>
      <div className="content-grid">
        <CatHero role={profile.role} exam={nextExam} examState={loading ? "loading" : examsAvailable ? "ready" : "unavailable"}><div><span className="hero-kicker">{activeSession?.paused_at ? "الجلسة متوقفة مؤقتًا" : activeSession ? "جلسة جارية الآن" : nextExam ? "الاختبار القادم" : `متابعة ${studentName} اليوم`}</span><h2>{activeSession ? `${subjectById.get(activeSession.subject_id ?? "")?.name ?? "جلسة دراسة"} — ${formatDuration(elapsed)}` : nextExam ? nextExam.title : "لا توجد اختبارات قريبة"}</h2><p>{activeSession ? activeSession.paused_at ? `سبب التوقف: ${activeSession.pause_reason ?? "غير مذكور"}` : chapterById.get(activeSession.chapter_id ?? "")?.title : nextExam ? `${subjectById.get(nextExam.subject_id)?.name ?? ""} • ${new Intl.DateTimeFormat("ar-IQ", { timeZone: "Asia/Baghdad", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(nextExam.scheduled_at))}` : "يمكن بدء جلسة جديدة أو متابعة الجدول والمواد."}</p><button onClick={() => router.push(activeSession ? "/sessions" : nextExam ? "/exams" : "/sessions")}><Play size={18} fill="currentColor" />{activeSession ? activeSession.paused_at ? "إدارة الجلسة المتوقفة" : "عرض الجلسة المباشرة" : nextExam ? "عرض الاختبارات" : "بدء جلسة الدراسة"}</button></div></CatHero>
        <NotificationNudge userId={profile.id} />
        {profile.role === "student" && latestResult && (
          <div className="notification-nudge">
            <ClipboardCheck size={20} /><span>نتيجة اختبار · {latestResult.title}</span>
            <button type="button" onClick={() => router.push(`/exams#result-${latestResult.id}`)}>عرض النتيجة</button>
          </div>
        )}
        {lateSlot && (
          <div className="notification-nudge">
            <Clock3 size={20} /><span>مرّت 10 دقائق أو أكثر على موعد {lateSlot.title}. يمكنك بدء الجلسة أو تغيير موعدها.</span>
            <button type="button" onClick={() => router.push(`/schedule#slot-${lateSlot.id}`)}>عرض الجلسة</button>
          </div>
        )}
        <section className="stats-row"><article><span className="stat-icon green"><CheckCircle2 /></span><div><strong>{passedCount}</strong><small>فصول مكتملة</small></div></article><article><span className="stat-icon gold"><Clock3 /></span><div><strong>{formatDuration(studiedSeconds)}</strong><small>دراسة آخر 7 أيام</small></div></article><article><span className="stat-icon blue"><ClipboardCheck /></span><div><strong>{upcomingExams.length}</strong><small>اختبارات قادمة</small></div></article></section>
        <section className="panel schedule-panel"><div className="panel-heading"><div><span className="section-icon"><CalendarDays /></span><div><h3>جدول اليوم</h3><p>{dayNames[weekday]}</p></div></div><button onClick={() => router.push("/schedule")}>عرض الجدول كاملًا</button></div><div className="timeline">{schedule.length === 0 ? <p className="panel-empty">لا توجد جلسات اليوم.</p> : schedule.map((item) => { const change = changeBySchedule.get(item.id); return <article className="timeline-item" key={item.id}><span className="timeline-dot study" /><div className="timeline-copy"><strong>{item.title}</strong>{change && <small>تم تغيير الموعد</small>}</div><time>{formatTime(change?.new_start_time ?? item.start_time)} - {formatTime(change?.new_end_time ?? item.end_time)}</time></article>; })}</div></section>
        <section className="panel notes-panel"><div className="panel-heading"><div><span className="section-icon lavender"><MessageSquareText /></span><div><h3>آخر الملاحظات</h3><p>من العائلة</p></div></div><button onClick={() => router.push("/notes")}>كل الملاحظات</button></div>{notes.length === 0 ? <div className="empty-state"><span><MessageSquareText /></span><h4>لا توجد ملاحظات بعد</h4><button onClick={() => router.push("/notes")}>إضافة ملاحظة</button></div> : <div className="dashboard-notes">{notes.slice(0, 3).map((note) => <button key={note.id} onClick={() => router.push("/notes")}><strong>{profileById.get(note.author_id)?.full_name ?? "العائلة"}</strong><p>{note.content}</p></button>)}</div>}</section>
        <section className="panel progress-panel"><div className="panel-heading"><div><span className="section-icon peach"><BookOpen /></span><div><h3>تقدم المواد</h3><p>السادس العلمي</p></div></div><button onClick={() => router.push("/subjects")}>كل المواد</button></div><div className="subject-placeholder"><div className="subject-ring" style={{ background: `conic-gradient(#d8af5a ${percentage * 3.6}deg, #e9ece5 0deg)` }}><span>{percentage}%</span></div><div><strong>{passedCount} من {chapters.length} فصل مكتمل</strong><p>{readyCount ? `${readyCount} فصل جاهز للاختبار.` : "يُحتسب التقدم بعد اعتماد اختبارات الفصول."}</p></div></div></section>
        <section className="panel family-panel"><div className="panel-heading"><div><span className="section-icon mint"><Users /></span><div><h3>العائلة</h3><p>المشتركون في المتابعة</p></div></div></div><div className="family-list">{profiles.filter((item) => item.role !== "student").map((item, index) => <div key={item.id}><span className={`mini-avatar avatar-${(index % 4) + 1}`}>{item.full_name.charAt(0)}</span><strong>{relationshipLabels[item.relationship]} {item.full_name}</strong></div>)}</div></section>
      </div>{loading && <div className="dashboard-loading"><CatWait compact /> جارٍ تحديث البيانات...</div>}</section>
  </main>;
}

export default function Home() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [booting, setBooting] = useState(true);
  useEffect(() => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    if ("serviceWorker" in navigator) navigator.serviceWorker.register(`${basePath}/sw.js`).catch(() => undefined);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return setBooting(false);
    try { const session = JSON.parse(raw) as StoredSession; loadProfile(session.accessToken, session.userId).then((nextProfile) => { applyTheme(nextProfile.theme); setProfile(nextProfile); }).catch(() => localStorage.removeItem(STORAGE_KEY)).finally(() => setBooting(false)); }
    catch { localStorage.removeItem(STORAGE_KEY); setBooting(false); }
  }, []);
  async function logout() { try { await removePhoneSubscription(); } catch { /* Browser subscription is removed locally when possible. */ } await supabase.auth.signOut().catch(() => undefined); localStorage.removeItem(STORAGE_KEY); applyTheme("forest"); setProfile(null); }
  if (booting) return <main className="boot-screen" dir="rtl"><BrandMark /><div className="boot-cat" role="status"><CatWait /><span>جارٍ فتح المنصة…</span></div></main>;
  if (!profile) return <LoginScreen onLogin={(nextProfile) => {
    setProfile(nextProfile);
    window.dispatchEvent(new Event(loginCurtainEvent));
  }} />;
  return <Dashboard profile={profile} onLogout={logout} />;
}
