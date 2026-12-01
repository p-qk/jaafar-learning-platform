import { catHeight, catWidth, smoothStep, type CatPose } from "./shadow-cat";

export type CurtainDirection = "down" | "left";
type Point = { x: number; y: number };
type RopePoint = Point & { previousX: number; previousY: number };

export type CurtainFrame = {
  edge: number;
  flutter: number;
  foldPhase: number;
  actor: Point & { scale: number; opacity: number; pose: CatPose };
  fabricOpacity: number;
  ropeOpacity: number;
  rope: readonly Point[];
};

export const curtainSeconds: Record<CurtainDirection, number> = { down: 2.25, left: 2.78 };

export function curtainHem(edge: number, along: number, phase: number, flutter: number) {
  return edge + Math.sin(along / 47 + phase) * flutter * .32
    + Math.sin(along / 113 - phase * .8) * flutter * .55;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

class Spring {
  velocity = 0;

  constructor(public position: number, private stiffness: number, private damping: number) {}

  step(target: number, dt: number) {
    // Spring force and damping are expressed in seconds so pacing does not depend on refresh rate.
    this.velocity += ((target - this.position) * this.stiffness - this.velocity * this.damping) * dt;
    this.position += this.velocity * dt;
  }
}

class Rope {
  readonly points: RopePoint[] = [];
  private readonly segments = 16;

  step(dt: number, start: Point, end: Point, grip: number) {
    if (this.points.length === 0) {
      for (let index = 0; index <= this.segments; index++) {
        const portion = index / this.segments;
        const x = start.x + (end.x - start.x) * portion;
        const y = start.y + (end.y - start.y) * portion + 10 * Math.sin(portion * Math.PI);
        this.points.push({ x, y, previousX: x, previousY: y });
      }
    }

    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    const segmentLength = (distance + (7 + distance * .065) * (1 - grip)) / this.segments;
    Object.assign(this.points[0], start);
    Object.assign(this.points[this.segments], end);

    for (let index = 1; index < this.segments; index++) {
      const point = this.points[index];
      const vx = (point.x - point.previousX) * .96;
      const vy = (point.y - point.previousY) * .96;
      point.previousX = point.x;
      point.previousY = point.y;
      point.x += vx;
      point.y += vy + 780 * dt * dt;
    }

    // Share the distance correction between free neighbours while keeping both ends anchored.
    for (let pass = 0; pass < 7; pass++) {
      for (let index = 0; index < this.segments; index++) {
        const first = this.points[index];
        const second = this.points[index + 1];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const length = Math.hypot(dx, dy);
        if (length < .001) continue;
        const correction = (length - segmentLength) / length * .83;
        const firstWeight = index === 0 ? 0 : index + 1 === this.segments ? 1 : .5;
        first.x += dx * correction * firstWeight;
        first.y += dy * correction * firstWeight;
        second.x -= dx * correction * (1 - firstWeight);
        second.y -= dy * correction * (1 - firstWeight);
      }
    }
  }
}

export function createCurtainMotion(direction: CurtainDirection, width: number, height: number) {
  const down = direction === "down";
  const actorWidth = clamp(width * .195, 112, 240);
  const scale = actorWidth / catWidth;
  const actorX = clamp(width * .055, 11, 84);
  const actorY = height * .81 - catHeight * scale;
  const firstEdge = down ? .105 * height : width + 23;
  const cloth = new Spring(firstEdge, 110, 16);
  const lean = new Spring(0, 190, 18);
  const rope = new Rope();
  let time = 0;

  return function advance(seconds: number): CurtainFrame {
    const release = down ? 1.42 : 2.12;
    const targetTime = clamp(seconds, time, curtainSeconds[direction]);
    let actor!: CurtainFrame["actor"];
    let flutter = 0;
    let foldPhase = 0;
    let ropeOpacity = 0;

    do {
      const dt = Math.min(targetTime - time, 1 / 120);
      time += dt;
      const cycle = clamp((time - .18) / (down ? .55 : .68), 0, 2.9999);
      const strokeIndex = Math.floor(cycle);
      const phase = cycle - strokeIndex;
      const pull = smoothStep(.25, .84, phase);
      const handover = smoothStep(.83, .98, phase);
      const bracing = smoothStep(.04, .27, time);
      const lettingGo = smoothStep(release, release + .33, time);
      lean.step((-.16 + pull * 1.15) * bracing * (1 - lettingGo), dt);
      // Each completed stroke pays out another third of the track.
      const travel = (strokeIndex + pull) / 3;
      const edgeTarget = down
        ? firstEdge + height * (.59 * travel + 1.59 * smoothStep(1.16, 2.15, time))
        : firstEdge - (width + 65) * travel;
      cloth.step(edgeTarget, dt);
      flutter = 2 + 4 * lettingGo + Math.min(19, Math.abs(cloth.velocity) * .012);
      foldPhase = time * 4.3;

      const armY = down ? 32 : 55;
      const liftPaws = bracing * (1 - lettingGo);
      const pullingPaw = { x: 147 - 37 * pull, y: 94 + (armY - 94) * liftPaws };
      const reachingPaw = {
        x: 110 + 37 * smoothStep(.21, .95, phase),
        y: 94 + (armY - 94 - 13 * Math.sin(Math.PI * smoothStep(.12, .96, phase))) * liftPaws,
      };
      const holding = strokeIndex % 2 === 0 ? 0 : 1;
      const pose: CatPose = {
        lean: lean.position,
        lift: 2.6 * lean.position,
        tail: Math.sin(time * 5) * 4 + 6 * lean.position,
        front: holding === 0 ? [pullingPaw, reachingPaw] : [reachingPaw, pullingPaw],
        hind: [{ x: 48, y: 94 }, { x: 66, y: 94 }],
      };
      actor = {
        x: actorX - 12 * lettingGo,
        y: down
          ? height * (.40 + .37 * travel + .29 * smoothStep(1.28, 1.99, time)) - actorWidth * .34
          : actorY,
        scale,
        pose,
        opacity: smoothStep(0, .18, time) * (1 - smoothStep(release + .06, curtainSeconds[direction] - .04, time)),
      };

      const paw = {
        x: actor.x + (pullingPaw.x + (reachingPaw.x - pullingPaw.x) * handover) * scale,
        y: actor.y + (pullingPaw.y + (reachingPaw.y - pullingPaw.y) * handover) * scale,
      };
      const along = down ? clamp(paw.x + 12, 0, width) : paw.y - 11 * scale;
      const attachment = curtainHem(cloth.position, along, foldPhase, flutter);
      const hem = down ? { x: along, y: attachment } : { x: attachment, y: along };
      const separation = down ? paw.y - hem.y : hem.x - paw.x;
      const releaseNearEdge = Math.max(lettingGo, 1 - smoothStep(1, 30, separation));
      const looseEnd = {
        x: paw.x + ((down ? hem.x - 17 : hem.x - 26) - paw.x) * releaseNearEdge,
        y: paw.y + ((down ? hem.y + 53 : hem.y + 22) - paw.y) * releaseNearEdge,
      };
      rope.step(dt, hem, looseEnd, bracing * (1 - releaseNearEdge));
      ropeOpacity = smoothStep(.04, .22, time) * (1 - releaseNearEdge);
    } while (time < targetTime);

    return {
      edge: cloth.position,
      flutter,
      foldPhase,
      actor,
      fabricOpacity: (down ? .96 : .91) * smoothStep(0, .14, time)
        * (1 - smoothStep(curtainSeconds[direction] - .34, curtainSeconds[direction], time)),
      ropeOpacity,
      rope: rope.points,
    };
  };
}
