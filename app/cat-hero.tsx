"use client";

import { Clock3, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { curriculumSubjects, type CurriculumCard } from "../lib/curriculum-card";
import { shuffledCardIndices, studyCards } from "../lib/curriculum-deck";
import PlatformCat from "./platform-cat";

export default function CatHero({ children }: { children: ReactNode }) {
  const bag = useRef<number[]>([]);
  const last = useRef<number | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  const sequence = useRef(0);
  const [message, setMessage] = useState<{ id: number; card: CurriculumCard } | null>(null);

  function talk() {
    if (!bag.current.length) bag.current = shuffledCardIndices(last.current);
    const index = bag.current.pop();
    if (index === undefined) return;
    last.current = index;
    setMessage({ id: ++sequence.current, card: studyCards[index] });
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
            <span className="hero-cat-cue">اعطيك معلومة ؟</span>
          </button>
        </div>
      </section>
      <div id="cat-speech" className="cat-speech-region" aria-live="polite" aria-atomic="true">
        {message && (
          <div className="cat-speech" key={message.id}>
            <button type="button" className="cat-speech-close" onClick={close} aria-label="إغلاق بطاقة المراجعة"><X size={17} /></button>
            <strong>{curriculumSubjects[message.card.subject]} · {message.card.topic}</strong>
            <p>{message.card.text}</p>
            {message.card.example && <p className="cat-speech-example" dir="auto">{message.card.example}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
