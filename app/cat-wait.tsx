import { walkingCatSprite } from "../lib/walking-cat";

export default function CatWait({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? "cat-wait cat-wait-compact" : "cat-wait"} aria-hidden="true">
      <span className="cat-wait-sprite" style={{ backgroundImage: `url("${walkingCatSprite}")` }} />
    </span>
  );
}
