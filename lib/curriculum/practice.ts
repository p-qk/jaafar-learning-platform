import type { CurriculumCard, Subject } from "../curriculum-card";

const settings = [
  [2, 3], [3, 5], [4, 7], [5, 9],
  [6, 6], [7, 4], [8, 8], [9, 10],
] as const;

export function practice(subject: Subject, topic: string, explanation: string, solve: (a: number, b: number) => string): CurriculumCard[] {
  const examples = new Set(settings.map(([a, b]) => solve(a, b)));
  return Array.from(examples, (example) => ({
    subject, topic, text: explanation, example, kind: "exercise",
  }));
}

export function number(value: number) {
  return String(Number(value.toPrecision(5)));
}
