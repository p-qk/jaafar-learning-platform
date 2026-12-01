import { catGround, catWidth, smoothStep, stancePose, type CatPose } from "./shadow-cat";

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

export const curtainSeconds: Record<CurtainDirection, number> = { down: 2.54, left: 3.02 };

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

function reachAndPull(phase: number, side: 0 | 1, lean: number) {
  const pose = stancePose();
  const floor = pose.front[side];
  const lift = smoothStep(.03, .21, phase);
  const extension = smoothStep(.17, .36, phase);
  const stroke = smoothStep(.41, .77, phase);
  const settle = smoothStep(.79, .98, phase);

  // Curl the wrist while lifting, extend it to touch, then fold the elbow during the pull.
  const targetX = floor.x + 5 * lift + (144 - floor.x - 5) * extension - 24 * stroke;
  const targetY = catGround - 23 * lift - 10 * extension + 6 * stroke;
  const contact = smoothStep(.28, .36, phase) * (1 - smoothStep(.77, .86, phase));
  pose.front[side] = {
    x: targetX + (floor.x - targetX) * settle,
    y: targetY + (catGround - targetY) * settle,
    pitch: (-.85 * lift + 1.83 * extension - 1.12 * stroke) * (1 - settle),
  };
  pose.lean = lean;
  pose.lift = 5 * lean;
  return { pose, paw: pose.front[side], contact };
}

export function createCurtainMotion(direction: CurtainDirection, width: number, height: number) {
  const down = direction === "down";
  const actorWidth = clamp(width * .195, 112, 240);
  const scale = actorWidth / catWidth;
  const actorX = clamp(width * .055, 11, 84);
  const actorY = height * .80 - catGround * scale;
  const firstEdge = down ? .105 * height : width + 23;
  const nearSide = actorX + actorWidth + 27;
  const cloth = new Spring(firstEdge, 110, 16);
  const lean = new Spring(0, 190, 18);
  const rope = new Rope();
  let time = 0;

  return function advance(seconds: number): CurtainFrame {
    const release = down ? 1.87 : 2.51;
    const targetTime = clamp(seconds, time, curtainSeconds[direction]);
    let actor: CurtainFrame["actor"] = { x: actorX, y: actorY, scale, pose: stancePose(), opacity: 0 };
    let flutter = 0;
    let foldPhase = 0;
    let ropeOpacity = 0;

    do {
      const dt = Math.min(targetTime - time, 1 / 120);
      time += dt;
      const cycleLength = down ? .91 : .85;
      const pullCount = down ? 2 : 3;
      const cycle = clamp((time - .08) / cycleLength, 0, pullCount - Number.EPSILON * 4);
      const strokeIndex = Math.floor(cycle);
      const phase = cycle - strokeIndex;
      const pull = smoothStep(.41, .77, phase);
      const load = smoothStep(.30, .68, phase) * (1 - smoothStep(.79, .97, phase));
      const lettingGo = smoothStep(release, release + .24, time);
      lean.step(load * 1.12 - .17 * smoothStep(.07, .20, phase) * (1 - smoothStep(.27, .41, phase)), dt);
      const travel = (strokeIndex + pull) / pullCount;
      const edgeTarget = down
        ? firstEdge + height * (.60 * travel + 1.59 * smoothStep(1.61, 2.43, time))
        : firstEdge - (firstEdge - nearSide) * Math.min(1, (strokeIndex + pull) / 2)
          - (nearSide + 42) * (strokeIndex === 2 ? pull : 0);
      cloth.step(edgeTarget, dt);
      flutter = 2 + 4 * lettingGo + Math.min(19, Math.abs(cloth.velocity) * .012);
      foldPhase = time * 4.3;

      // One forepaw reaches while the other three keep their ground positions.
      const { pose, paw, contact } = reachAndPull(phase, strokeIndex % 2 === 0 ? 0 : 1, lean.position);
      pose.tail = Math.sin((time - .13) * 4) * 3.5 + 7 * lean.position;
      actor = {
        x: actorX,
        y: actorY,
        scale,
        pose,
        opacity: smoothStep(0, .18, time) * (1 - smoothStep(release + .06, curtainSeconds[direction] - .04, time)),
      };

      const grip = {
        x: actor.x + (paw.x + 2) * scale,
        y: actor.y + paw.y * scale,
      };
      const along = down ? actor.x + 157 * scale : actor.y + 61 * scale;
      const attachment = curtainHem(cloth.position, along, foldPhase, flutter);
      const hem = down ? { x: along, y: attachment } : { x: attachment, y: along };
      // Between tugs the end sags near the reach point. It never snaps between paws.
      const idle = { x: actor.x + 149 * scale, y: actor.y + 70 * scale };
      const end = { x: idle.x + (grip.x - idle.x) * contact, y: idle.y + (grip.y - idle.y) * contact };
      const separation = down ? end.y - hem.y : hem.x - end.x;
      const releaseNearEdge = Math.max(lettingGo, 1 - smoothStep(-4, 16, separation));
      const looseEnd = {
        x: end.x + ((down ? hem.x - 17 : hem.x - 26) - end.x) * releaseNearEdge,
        y: end.y + ((down ? hem.y + 53 : hem.y + 22) - end.y) * releaseNearEdge,
      };
      rope.step(dt, hem, looseEnd, contact * (1 - releaseNearEdge));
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
