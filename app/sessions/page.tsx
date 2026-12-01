"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Pause,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { getStudentContext } from "../../lib/student-context";
import { studyDateKey, studyWeekday } from "../../lib/study-date";
import CatWait from "../cat-wait";
import SectionMenu from "../section-menu";
import styles from "./sessions.module.css";

type Profile = {
  id: string;
  full_name: string;
  role: "student" | "guardian" | "admin";
  linked_student_id: string | null;
};

type Subject = {
  id: string;
  name: string;
  color: string;
};

type Chapter = {
  id: string;
  subject_id: string;
  title: string;
  chapter_number: number;
};

type StudySession = {
  id: string;
  student_id: string;
  subject_id: string | null;
  chapter_id: string | null;
  status: "active" | "completed" | "cancelled";
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  student_note: string | null;
  paused_at: string | null;
  pause_reason: string | null;
  paused_by: string | null;
  total_paused_seconds: number;
};

function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => value.toString().padStart(2, "0"))
    .join(":");
}

export default function SessionsPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [studentId, setStudentId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedChapter, setSelectedChapter] = useState("");
  const [scheduledSlot, setScheduledSlot] = useState<{ id: string; title: string; date: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [now, setNow] = useState(Date.now());

  async function initialize() {
    const stored = localStorage.getItem("jaafar-learning-session");

    if (!stored) {
      window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
      return;
    }

    const savedSession = JSON.parse(stored);

    const { error: sessionError } = await supabase.auth.setSession({
      access_token: savedSession.accessToken,
      refresh_token: savedSession.refreshToken,
    });

    if (sessionError) {
      localStorage.removeItem("jaafar-learning-session");
      window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
      return;
    }

    const { data: currentProfile } = await supabase
      .from("profiles")
      .select("id, full_name, role, linked_student_id")
      .eq("id", user.id)
      .single();

    if (!currentProfile) {
      setLoading(false);
      return;
    }

    setProfile(currentProfile);

    let targetId: string;
    try {
      targetId = (await getStudentContext(currentProfile)).studentId;
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "تعذر تحديد التلميذ.");
      setLoading(false);
      return;
    }
    setStudentId(targetId);

    const params = new URLSearchParams(window.location.search);
    const slot = params.get("slot");
    const date = studyDateKey();
    if (currentProfile.role === "student" && slot && params.get("date") === date
        && /^[0-9a-f-]{36}$/.test(slot)) {
      const { data: scheduled } = await supabase.from("study_schedule")
        .select("id, title").eq("id", slot).eq("student_id", targetId)
        .eq("day_of_week", studyWeekday(date)).eq("is_active", true).maybeSingle();
      setScheduledSlot(scheduled ? { ...scheduled, date } : null);
    } else {
      setScheduledSlot(null);
    }

    const [
      { data: subjectsData },
      { data: chaptersData },
      { data: sessionsData },
    ] = await Promise.all([
      supabase
        .from("subjects")
        .select("id, name, color")
        .eq("is_active", true)
        .order("sort_order"),

      supabase
        .from("chapters")
        .select("id, subject_id, title, chapter_number")
        .eq("is_active", true)
        .order("sort_order"),

      supabase
        .from("study_sessions")
        .select("*")
        .eq("student_id", targetId)
        .order("started_at", { ascending: false })
        .limit(15),
    ]);

    setSubjects(subjectsData ?? []);
    setChapters(chaptersData ?? []);
    setSessions(sessionsData ?? []);
    setLoading(false);
  }

  useEffect(() => {
    initialize();

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    const channel = supabase
      .channel("live-study-session")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "study_sessions",
        },
        initialize
      )
      .subscribe();

    return () => {
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  const activeSession = sessions.find(
    (session) => session.status === "active"
  );

  const completedSessions = sessions.filter(
    (session) => session.status === "completed"
  );

  const availableChapters = chapters.filter(
    (chapter) => chapter.subject_id === selectedSubject
  );

  const elapsedSeconds = activeSession
    ? Math.max(
        0,
        Math.floor(
          ((activeSession.paused_at
            ? new Date(activeSession.paused_at).getTime()
            : now) -
            new Date(activeSession.started_at).getTime()) /
            1000
        ) - (activeSession.total_paused_seconds ?? 0)
      )
    : 0;

  const subjectById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects]
  );

  const chapterById = useMemo(
    () => new Map(chapters.map((chapter) => [chapter.id, chapter])),
    [chapters]
  );

  async function startSession() {
    if (!profile || profile.role !== "student" || working) return;

    if (!selectedSubject || !selectedChapter) {
      window.alert("اختر المادة والفصل أولًا.");
      return;
    }

    setWorking(true);

    const { error } = await supabase.from("study_sessions").insert({
      student_id: profile.id,
      subject_id: selectedSubject,
      chapter_id: selectedChapter,
      status: "active",
      schedule_id: scheduledSlot?.date === studyDateKey() ? scheduledSlot.id : null,
    });

    setWorking(false);

    if (error) {
      window.alert(error.code === "23505" ? "لديك جلسة جارية بالفعل. حدّث الصفحة لمتابعتها." : error.message);
      return;
    }

    await initialize();
  }

  async function finishSession() {
    if (!profile || !activeSession) return;

    const note = profile.role === "student"
      ? window.prompt("اكتب ملاحظة قصيرة عن الجلسة، أو اتركها فارغة:")
      : null;

    if (!window.confirm("هل تريد إنهاء الجلسة الآن؟")) return;

    setWorking(true);

    const { error } = await supabase.rpc("finish_study_session", {
      target_session_id: activeSession.id,
      session_note_text: note?.trim() || null,
    });

    setWorking(false);

    if (error) {
      window.alert(error.message);
      return;
    }

    await initialize();
  }

  async function pauseSession() {
    if (!profile || !activeSession) return;

    const reason = window.prompt("ما سبب التوقف المؤقت؟ مثال: وقت الطعام");
    if (reason === null) return;
    if (!reason.trim()) {
      window.alert("اكتب سبب التوقف المؤقت أولًا.");
      return;
    }

    setWorking(true);
    const { error } = await supabase.rpc("pause_study_session", {
      target_session_id: activeSession.id,
      pause_reason_text: reason.trim(),
    });
    setWorking(false);

    if (error) {
      window.alert(error.message);
      return;
    }

    await initialize();
  }

  async function resumeSession() {
    if (!profile || !activeSession) return;

    setWorking(true);
    const { error } = await supabase.rpc("resume_study_session", {
      target_session_id: activeSession.id,
    });
    setWorking(false);

    if (error) {
      window.alert(error.message);
      return;
    }

    await initialize();
  }

  async function deleteSession(session: StudySession) {
    if (profile?.role !== "admin") return;

    if (!window.confirm("حذف هذه الجلسة نهائيًا وتصحيح مجموع وقت الدراسة؟")) return;

    const { error } = await supabase.rpc("admin_delete_study_session", {
      target_session_id: session.id,
    });

    if (error) {
      window.alert(error.message);
      return;
    }

    await initialize();
  }

  if (loading) {
    return (
      <main className={styles.loading} role="status">
        <CatWait />
        <p>جارٍ تحميل جلسات الدراسة...</p>
      </main>
    );
  }

  return (
    <main className={styles.page} dir="rtl" data-study-page="sessions">
      <header className={styles.header}>
        <div>
          <div className="section-nav"><Link href="/" className={styles.back}>
            <ArrowRight size={18} />الرئيسية
          </Link><SectionMenu isAdmin={profile?.role === "admin"} /></div>
          <h1>جلسات الدراسة</h1>
          <p>متابعة مباشرة لوقت الدراسة والمادة والفصل</p>
        </div>

        <span className={styles.account}>
          {profile?.full_name}
        </span>
      </header>

      <section className={styles.liveCard} data-motion-panel data-session-state={activeSession?.paused_at ? "paused" : activeSession ? "active" : "idle"}>
        <div className={styles.liveHeading}>
          <span className={styles.clockIcon}>
            <Clock3 />
          </span>

          <div>
            <small>
              {activeSession?.paused_at
                ? "الجلسة متوقفة مؤقتًا"
                : activeSession
                  ? "جلسة جارية الآن"
                  : "لا توجد جلسة جارية"}
            </small>
            <h2>
              {activeSession
                ? subjectById.get(activeSession.subject_id ?? "")?.name
                : "ابدأ جلسة جديدة"}
            </h2>
          </div>

          {activeSession && (
            <span className={activeSession.paused_at ? styles.pausedBadge : styles.liveBadge}>
              {activeSession.paused_at ? "متوقفة" : "مباشر"}
            </span>
          )}
        </div>

        {activeSession ? (
          <>
            <div className={styles.timer}>
              {formatDuration(elapsedSeconds)}
            </div>

            <p className={styles.activeChapter}>
              <BookOpen size={17} />
              {chapterById.get(activeSession.chapter_id ?? "")?.title}
            </p>

            {activeSession.paused_at && (
              <div className={styles.pauseNotice}>
                <strong>سبب التوقف:</strong>
                <span>{activeSession.pause_reason}</span>
              </div>
            )}

            {(profile?.role === "student" || profile?.role === "admin") && (
              <div className={styles.sessionControls}>
                {activeSession.paused_at ? (
                  <button
                    className={styles.resumeButton}
                    onClick={resumeSession}
                    disabled={working}
                  >
                    <Play size={17} fill="currentColor" />
                    استئناف الجلسة
                  </button>
                ) : (
                  <button
                    className={styles.pauseButton}
                    onClick={pauseSession}
                    disabled={working}
                  >
                    <Pause size={17} fill="currentColor" />
                    إيقاف مؤقت
                  </button>
                )}

                <button
                  className={styles.stopButton}
                  onClick={finishSession}
                  disabled={working}
                >
                  <Square size={17} fill="currentColor" />
                  إنهاء الجلسة
                </button>
              </div>
            )}

            {profile?.role === "guardian" && (
              <p className={styles.guardianMessage}>
                {activeSession.paused_at
                  ? "الجلسة متوقفة مؤقتًا، وسيظهر الاستئناف هنا فورًا."
                  : "التلميذ يدرس الآن، وسيظهر وقت الجلسة هنا مباشرة."}
              </p>
            )}

            {profile?.role === "admin" && (
              <>
                <p className={styles.guardianMessage}>
                  يمكنك كمدير إيقاف الجلسة مؤقتًا أو إنهاؤها عند الحاجة.
                </p>
                <button
                  className={styles.adminDeleteButton}
                  onClick={() => deleteSession(activeSession)}
                >
                  <Trash2 size={16} />
                  حذف الجلسة المفتوحة بالخطأ
                </button>
              </>
            )}
          </>
        ) : profile?.role === "student" ? (
          <div className={styles.startForm}>
            {scheduledSlot && <p className={styles.guardianMessage} style={{ gridColumn: "1 / -1" }}>
              جلسة من الجدول · {scheduledSlot.title}
            </p>}
            <label>
              المادة
              <select
                value={selectedSubject}
                onChange={(event) => {
                  setSelectedSubject(event.target.value);
                  setSelectedChapter("");
                }}
              >
                <option value="">اختر المادة</option>
                {subjects.map((subject) => (
                  <option value={subject.id} key={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              الفصل
              <select
                value={selectedChapter}
                onChange={(event) =>
                  setSelectedChapter(event.target.value)
                }
                disabled={!selectedSubject}
              >
                <option value="">اختر الفصل</option>
                {availableChapters.map((chapter) => (
                  <option value={chapter.id} key={chapter.id}>
                    الفصل {chapter.chapter_number}: {chapter.title}
                  </option>
                ))}
              </select>
            </label>

            <button
              className={styles.startButton}
              onClick={startSession}
              disabled={working}
            >
              <Play size={18} fill="currentColor" />
              بدء الجلسة
            </button>
          </div>
        ) : (
          <p className={styles.guardianMessage}>
            عندما يبدأ التلميذ الدراسة ستظهر الجلسة والعداد هنا فورًا.
          </p>
        )}
      </section>

      <section className={styles.history} data-motion-panel>
        <div className={styles.sectionTitle}>
          <div>
            <h2>الجلسات السابقة</h2>
            <p>آخر جلسات التلميذ المكتملة</p>
          </div>
          <span>{completedSessions.length} جلسات</span>
        </div>

        <div className={styles.sessionList} data-motion-list="ledger">
          {completedSessions.length === 0 ? (
            <div className={styles.empty}>
              <Clock3 />
              <p>لا توجد جلسات مكتملة بعد.</p>
            </div>
          ) : (
            completedSessions.map((session) => (
              <article className={styles.sessionItem} key={session.id}>
                <span className={styles.doneIcon}>
                  <CheckCircle2 />
                </span>

                <div className={styles.sessionInfo}>
                  <strong>
                    {subjectById.get(session.subject_id ?? "")?.name}
                  </strong>
                  <small>
                    {chapterById.get(session.chapter_id ?? "")?.title}
                  </small>
                  {session.student_note && (
                    <p>{session.student_note}</p>
                  )}
                </div>

                <div className={styles.sessionTime}>
                  <strong>
                    {formatDuration(session.duration_seconds)}
                  </strong>
                  <small>
                    {new Intl.DateTimeFormat("ar-IQ", {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    }).format(new Date(session.started_at))}
                  </small>
                </div>

                {profile?.role === "admin" && (
                  <button
                    className={styles.adminDeleteButton}
                    onClick={() => deleteSession(session)}
                  >
                    <Trash2 size={15} />
                    حذف
                  </button>
                )}
              </article>
            ))
          )}
        </div>
      </section>
    </main>
  );
}
