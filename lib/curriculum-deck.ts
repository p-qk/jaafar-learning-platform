import { arabicCards } from "./curriculum/arabic";
import { biologyCards } from "./curriculum/biology";
import { chemistryCards } from "./curriculum/chemistry";
import { englishCards } from "./curriculum/english";
import { islamicCards } from "./curriculum/islamic";
import { mathematicsCards } from "./curriculum/mathematics";
import { mathPractice } from "./curriculum/math-practice";
import { physicsCards } from "./curriculum/physics";
import { chemistryPractice, physicsPractice } from "./curriculum/science-practice";

export const studyCards = [
  ...islamicCards, ...arabicCards, ...englishCards, ...mathematicsCards,
  ...physicsCards, ...chemistryCards, ...biologyCards,
  ...mathPractice, ...physicsPractice, ...chemistryPractice,
];

export function shuffledCardIndices(previous?: number): number[] {
  const indices = studyCards.map((_, index) => index);
  for (let cursor = indices.length - 1; cursor > 0; cursor--) {
    const swap = Math.floor(Math.random() * (cursor + 1));
    [indices[cursor], indices[swap]] = [indices[swap], indices[cursor]];
  }
  const next = indices.length - 1;
  if (indices[next] === previous && next > 0) {
    [indices[0], indices[next]] = [indices[next], indices[0]];
  }
  return indices;
}
