export type CurtainDirection = "down" | "left";
type Point = { x: number; y: number };
type RopePoint = Point & { previousX: number; previousY: number };

export type CurtainFrame = {
  edge: number;
  flutter: number;
  foldPhase: number;
  actor: Point & { width: number; angle: number; opacity: number };
  fabricOpacity: number;
  ropeOpacity: number;
  rope: readonly Point[];
};

export const curtainSeconds: Record<CurtainDirection, number> = { down: 2.25, left: 1.68 };

export function curtainHem(edge: number, along: number, phase: number, flutter: number) {
  return edge + Math.sin(along / 47 + phase) * flutter * .32
    + Math.sin(along / 113 - phase * .8) * flutter * .55;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function glide(start: number, end: number, time: number) {
  const amount = clamp((time - start) / (end - start), 0, 1);
  return amount * amount * (3 - 2 * amount);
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
  const actorX = clamp(width * .068, 13, 110);
  const firstEdge = down ? .105 * height : Math.max(width * .55, actorX + actorWidth + 35);
  const cloth = new Spring(firstEdge, 110, 16);
  const lean = new Spring(0, 190, 18);
  const grip = new Spring(0, 195, 22);
  const rope = new Rope();
  let time = 0;

  return function advance(seconds: number): CurtainFrame {
    const release = down ? 1.62 : 1.11;
    const targetTime = Math.max(seconds, time);
    let actor: CurtainFrame["actor"] = { x: actorX, y: 0, width: actorWidth, angle: 0, opacity: 0 };
    let flutter = 0;
    let foldPhase = 0;

    do {
      const dt = Math.min(targetTime - time, 1 / 120);
      time += dt;
      const pulling = glide(.15, .45, time);
      const lettingGo = glide(release, release + .28, time);
      grip.step(pulling * (1 - lettingGo), dt);
      lean.step((-.35 * glide(.06, .19, time) + 1.35 * pulling) * (1 - lettingGo), dt);
      const edgeTarget = down
        ? firstEdge + height * (.49 * glide(.32, 1.14, time) + 1.58 * glide(1.12, 2.16, time))
        : firstEdge + width * (.012 * pulling - .24 * glide(.31, 1.01, time) - .46 * glide(.9, 1.63, time));
      cloth.step(edgeTarget, dt);
      flutter = 1.8 + (1 - grip.position) * 5 + Math.min(19, Math.abs(cloth.velocity) * .012);
      foldPhase = time * 4.3;

      actor = {
        x: actorX - Math.min(actorX * .55, 38) * lean.position - (down ? 0 : 24 * lettingGo),
        y: down
          ? height * (.43 + .27 * pulling + .4 * glide(1.18, 1.96, time)) - actorWidth * .35
          : height * .73 - actorWidth * .35 + 9 * lean.position,
        width: actorWidth,
        angle: (down ? -17 : -3) - 9 * lean.position + 6 * lettingGo,
        opacity: glide(0, .16, time) * (1 - glide(release + .09, curtainSeconds[direction] - .03, time)),
      };

      // The pull sprite is positioned from its ground edge. The paw grip follows its pose.
      const radians = actor.angle * Math.PI / 180;
      const pawOffset = { x: actorWidth * .967, y: -actorWidth * .408 };
      const paw = {
        x: actor.x + pawOffset.x * Math.cos(radians) - pawOffset.y * Math.sin(radians),
        y: actor.y + actorWidth * .60 + pawOffset.x * Math.sin(radians) + pawOffset.y * Math.cos(radians),
      };
      const along = down ? clamp(paw.x + 8, 0, width) : clamp(paw.y - 18, height * .35, height * .76);
      const attachment = curtainHem(cloth.position, along, foldPhase, flutter);
      const hem = down ? { x: along, y: attachment } : { x: attachment, y: along };
      const looseEnd = {
        x: paw.x + ((down ? hem.x - 22 : hem.x + 31) - paw.x) * lettingGo,
        y: paw.y + ((down ? hem.y + 63 : hem.y + 20) - paw.y) * lettingGo,
      };
      rope.step(dt, hem, looseEnd, clamp(grip.position, 0, 1));
    } while (time < targetTime);

    return {
      edge: cloth.position,
      flutter,
      foldPhase,
      actor,
      fabricOpacity: (down ? .96 : .87) * glide(0, .11, time)
        * (1 - glide(curtainSeconds[direction] - .44, curtainSeconds[direction], time)),
      ropeOpacity: glide(.045, .19, time) * (1 - glide(release, release + .35, time)),
      rope: rope.points,
    };
  };
}
