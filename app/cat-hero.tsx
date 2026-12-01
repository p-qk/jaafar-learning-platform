"use client";

import { Clock3, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { catStudyIdeas, shuffleCatJokes } from "../lib/cat-dialogue";
import PlatformCat from "./platform-cat";

const baghdadExamTime = new Intl.DateTimeFormat("ar-IQ", {
  timeZone: "Asia/Baghdad",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
});

export default function CatHero({ children, role, exam, examState }: {
  children: ReactNode;
  role: "student" | "guardian" | "admin";
  exam?: { title: string; scheduled_at: string };
  examState: "loading" | "ready" | "unavailable";
}) {
  const bag = useRef<string[]>([]);
  const last = useRef<string | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  const sequence = useRef(0);
  const [message, setMessage] = useState<{ id: number; joke: string; idea: string } | null>(null);

  function talk() {
    if (!bag.current.length) bag.current = shuffleCatJokes(role, last.current);
    const joke = bag.current.pop();
    if (!joke) return;
    last.current = joke;
    setMessage({
      id: ++sequence.current,
      joke,
      idea: catStudyIdeas[Math.floor(Math.random() * catStudyIdeas.length)],
    });
  }

  function close() {
    setMessage(null);
    button.current?.focus();
  }

  return (
    <div className="cat-hero" onKeyDown={(event) => {
      if (event.key === "Escape" && message) close();
    }}>
      <section className="hero-card">
        {children}
        <div className="hero-visual">
          <span className="book book-one" aria-hidden="true" />
          <span className="book book-two" aria-hidden="true" />
          <span className="hero-clock" aria-hidden="true"><Clock3 /></span>
          <button ref={button} className="hero-cat-trigger" type="button" onClick={talk} aria-expanded={!!message} aria-controls="cat-speech">
            <PlatformCat pose="reclined" className="hero-cat" />
            <span className="hero-cat-cue">اسأل القط</span>
          </button>
        </div>
      </section>
      <div id="cat-speech" className="cat-speech-region" aria-live="polite" aria-atomic="true">
        {message && (
          <div className="cat-speech" key={message.id}>
            <button type="button" className="cat-speech-close" onClick={close} aria-label="إغلاق كلام القط"><X size={17} /></button>
            {examState === "loading" ? <strong>جارٍ التحقق من موعد الاختبار…</strong>
              : examState === "unavailable" ? <strong>موعد الاختبار غير متاح الآن</strong>
              : exam ? (
                <div className="cat-exam-date">
                  <strong>الاختبار القادم · {exam.title}</strong>
                  <time dateTime={exam.scheduled_at}>{baghdadExamTime.format(new Date(exam.scheduled_at))} بتوقيت بغداد</time>
                </div>
              ) : (
                <div><strong>ماكو اختبار قادم حاليًا</strong><p>{message.idea}</p></div>
              )}
            <p className="cat-punchline">{message.joke}</p>
          </div>
        )}
      </div>
    </div>
  );
}
