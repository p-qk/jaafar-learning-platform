export const curriculumSubjects = {
  physics: "الفيزياء",
  chemistry: "الكيمياء",
  biology: "الأحياء",
  mathematics: "الرياضيات",
  arabic: "اللغة العربية",
  english: "اللغة الإنكليزية",
  islamic: "التربية الإسلامية",
} as const;

export type Subject = keyof typeof curriculumSubjects;

export type CurriculumCard = {
  subject: Subject;
  topic: string;
  text: string;
  example?: string;
  kind: "review" | "exercise";
};

export function reviewCards(subject: Subject, topic: string, entries: string): CurriculumCard[] {
  return entries.trim().split("\n").map((entry) => {
    const [text, example] = entry.trim().split(" | ");
    return { subject, topic, text, example, kind: "review" };
  });
}
