import { blend, smoothStep, type CatPaw, type CatPoint, type CatPose } from "./shadow-cat";

export type CurtainDirection = "down" | "left";

export type CurtainFrame = {
  edge: number;
  flutter: number;
  foldPhase: number;
  actor: CatPoint & { scale: number; opacity: number; pose: CatPose };
  fabricOpacity: number;
  ropeOpacity: number;
  rope: readonly CatPoint[];
};

export const curtainSeconds: Record<CurtainDirection, number> = { down: 2.52, left: 2.76 };

export function curtainHem(edge: number, along: number, phase: number, flutter: number) {
  return edge + Math.sin(along / 47 + phase) * flutter * .32
    + Math.sin(along / 113 - phase * .8) * flutter * .55;
}

class Spring {
  velocity = 0;

  constructor(public position: number, private stiffness: number, private damping: number) {}

  step(target: number, dt: number) {
    this.velocity += ((target - this.position) * this.stiffness - this.velocity * this.damping) * dt;
    this.position += this.velocity * dt;
  }
}

// These paws act as anchors. Their pads stay against the visible left edge even as the torso swings.
const braceFore: CatPaw = { x: 2.7, y: 74, angle: -Math.PI / 2 };
const braceHind: [CatPaw, CatPaw] = [
  { x: 2.7, y: 134, angle: -Math.PI / 2 },
  { x: 2.7, y: 151, angle: -Math.PI / 2 },
];

function hangingPose(phase: number, tension: number, seconds: number, down: boolean): CatPose {
  const stretch = smoothStep(.06, .31, phase);
  const pull = smoothStep(.37, .72, phase);
  const recover = smoothStep(.81, .99, phase);
  const reach = {
    x: 39 + 44 * stretch - (down ? 19 : 29) * pull,
    y: 94 - (down ? 29 : 17) * stretch + (down ? 24 : 11) * pull,
    angle: -.48 + 1.38 * stretch - 1.62 * pull,
  };
  return {
    hanging: true,
    hip: { x: 19 + (2.7 * stretch - 3.6 * pull) * (1 - recover), y: 119 + 3.3 * tension },
    pitch: -1.10 + (.11 * stretch - .15 * pull) * (1 - recover) + .046 * Math.sin(seconds * 6),
    headPitch: -.57 + (.23 * stretch + .26 * pull) * (1 - recover),
    tailWave: Math.sin(seconds * 5.6 - .75) * .65 + tension * .65,
    front: [{
      x: blend(reach.x, 39, recover),
      y: blend(reach.y, 94, recover),
      angle: blend(reach.angle, -.48, recover),
    }, braceFore],
    hind: braceHind,
  };
}

export function createCurtainMotion(direction: CurtainDirection, width: number, height: number) {
  const down = direction === "down";
  const scale = Math.min(1.35, Math.max(.57, Math.min(width / 350, height / 420)), height / 225);
  const actorY = Math.max(0, height * .57 - 90 * scale);
  const firstEdge = down ? -18 : width + 17;
  const cloth = new Spring(firstEdge, 150, 21);
  const sag = new Spring(1, 145, 17);
  const rope = Array.from({ length: 17 }, () => ({ x: 0, y: 0 }));
  const duration = curtainSeconds[direction];
  const cycleLength = down ? .69 : .71;
  const pullCount = down ? 2 : 3;
  let time = 0;

  function cycleAt(seconds: number) {
    const cycle = Math.max(0, (seconds - .12) / cycleLength);
    if (cycle >= pullCount) return { index: pullCount - 1, phase: 1 };
    const index = Math.floor(cycle);
    return { index, phase: cycle - index };
  }

  return function advance(seconds: number): CurtainFrame {
    const target = Math.min(duration, Math.max(seconds, time));
    const release = .12 + (pullCount - 1 + .76) * cycleLength;
    const gripAt = (phase: number) => smoothStep(.25, .32, phase) * (1 - smoothStep(.74, .83, phase));

    while (time < target) {
      const dt = Math.min(target - time, 1 / 120);
      time += dt;
      const { index, phase } = cycleAt(time);
      const pull = smoothStep(.37, .72, phase);
      const progress = down
        ? (index + pull) / pullCount
        : [0, .16, .47][index] + [.16, .31, .53][index] * pull;
      const followThrough = smoothStep(release - .03, duration - .16, time);
      // The hand takes up the slack before each stroke. The folds continue to slide after release.
      const travel = down
        ? (height + 28) * (.69 * progress + 1.47 * followThrough)
        : width * .93 * progress + (width * .07 + 63) * followThrough;
      cloth.step(firstEdge + travel * (down ? 1 : -1), dt);
      sag.step(1 - gripAt(phase), dt);
    }

    const { phase } = cycleAt(time);
    const grip = gripAt(phase);
    const tension = smoothStep(.36, .64, phase) * (1 - smoothStep(.76, .96, phase));
    const pose = hangingPose(phase, tension, time, down);
    const flutter = Math.min(12, 1.8 + Math.abs(cloth.velocity) * .013);
    const foldPhase = time * 4.1;
    const along = down ? 100 * scale : actorY + 78 * scale;
    const attachment = curtainHem(cloth.position, along, foldPhase, flutter);
    const hem = down ? { x: along, y: attachment } : { x: attachment, y: along };
    const hand = pose.front[0];
    const released = smoothStep(release + .025, release + .26, time);
    const loose = {
      x: blend(89 * scale, hem.x + (down ? -10 : 23), released),
      y: blend(actorY + 87 * scale, hem.y + 20, released),
    };
    const tip = {
      x: blend(loose.x, (hand.x + 1) * scale, grip),
      y: blend(loose.y, actorY + hand.y * scale, grip),
    };
    const span = Math.hypot(hem.x - tip.x, hem.y - tip.y);
    for (let index = 0; index < rope.length; index++) {
      const t = index / (rope.length - 1);
      const arc = Math.sin(Math.PI * t);
      rope[index].x = blend(hem.x, tip.x, t)
        + (down ? arc * (3 + 7 * sag.position) * Math.sin(time * 5.2 - t * 3) : 0);
      rope[index].y = blend(hem.y, tip.y, t)
        + (down ? 0 : arc * (2 + Math.min(38, span * .085) * sag.position));
    }

    return {
      edge: cloth.position,
      flutter,
      foldPhase,
      actor: {
        x: 0, y: actorY, scale, pose,
        opacity: smoothStep(0, .19, time) * (1 - smoothStep(duration - .36, duration, time)),
      },
      fabricOpacity: (down ? .96 : .94) * smoothStep(0, .18, time)
        * (1 - smoothStep(duration - .30, duration, time)),
      ropeOpacity: smoothStep(.10, .25, time) * (1 - smoothStep(release, release + .24, time)),
      rope,
    };
  };
}
