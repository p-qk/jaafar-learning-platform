export type CatPoint = { x: number; y: number };
export type CatPaw = CatPoint & { angle: number };
export type CatPose = {
  hip: CatPoint;
  pitch: number;
  headPitch: number;
  tailWave: number;
  front: [CatPaw, CatPaw];
  hind: [CatPaw, CatPaw];
  hanging?: boolean;
};

export const catWidth = 163;
export const catHeight = 113;
export const catGround = 108;
const stride = 47;
const stance = .70;
const fullTurn = 2 * Math.PI;

export function blend(from: number, to: number, fraction: number) {
  return from + (to - from) * fraction;
}

export function smoothStep(start: number, end: number, time: number) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function walkFoot(cycle: number, touchdown: number, center: number, lift: number): CatPaw {
  const phase = cycle - touchdown - Math.floor(cycle - touchdown);
  const swing = Math.max(0, (phase - stance) / (1 - stance));
  const arc = Math.sin(Math.PI * swing);
  return {
    x: center + stride * (stance / 2 - phase + smoothStep(0, 1, swing)),
    y: catGround - lift * arc ** 2,
    angle: -.87 * Math.sin(fullTurn * swing) * arc,
  };
}

export function walkPose(cycle: number): CatPose {
  const phase = cycle * fullTurn;
  return {
    hip: { x: 66 + Math.cos(phase * 2 - .35), y: 74 + 1.8 * Math.cos(phase * 2 + .5) },
    pitch: .035 * Math.sin(phase * 2 - .42),
    headPitch: -.045 * Math.sin(phase * 2),
    tailWave: Math.sin(phase - .8),
    front: [walkFoot(cycle, .19, 119, 13), walkFoot(cycle, .69, 119, 13)],
    hind: [walkFoot(cycle, 0, 66, 15), walkFoot(cycle, .50, 66, 15)],
  };
}

export function standingPose(): CatPose {
  return {
    hip: { x: 66, y: 74 }, pitch: 0, headPitch: 0, tailWave: 0,
    front: [{ x: 121, y: catGround, angle: 0 }, { x: 111, y: catGround, angle: 0 }],
    hind: [{ x: 63, y: catGround, angle: 0 }, { x: 71, y: catGround, angle: 0 }],
  };
}

function bodyPoint(pose: CatPose, x: number, y: number) {
  const cosine = Math.cos(pose.pitch);
  const sine = Math.sin(pose.pitch);
  return { x: pose.hip.x + x * cosine - y * sine, y: pose.hip.y + x * sine + y * cosine };
}

function bendJoint(root: CatPoint, end: CatPoint, upper: number, lower: number, side: number) {
  const dx = end.x - root.x;
  const dy = end.y - root.y;
  const distance = Math.max(.001, Math.hypot(dx, dy));
  const reach = Math.min(upper + lower - .001, Math.max(Math.abs(upper - lower) + .001, distance));
  const along = (upper ** 2 + reach ** 2 - lower ** 2) / (2 * reach);
  const bend = side * Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  return { x: root.x + (along * dx - bend * dy) / distance, y: root.y + (along * dy + bend * dx) / distance };
}

function paintLimb(ctx: CanvasRenderingContext2D, root: CatPoint, paw: CatPaw, hind: boolean, hanging: boolean) {
  const distalLength = hind ? 12 : 5;
  const ankleAngle = paw.angle + (hind ? .40 : .12);
  const ankle = {
    x: paw.x - distalLength * Math.sin(ankleAngle),
    y: paw.y - distalLength * Math.cos(ankleAngle),
  };
  const bendSide = hanging && paw.angle < -1 ? -1 : hind ? -1 : 1;
  const joint = bendJoint(root, ankle, hind ? 20 : 19, hind ? 24 : 26, bendSide);
  const rootRadius = hind ? 10.8 : 6.4;
  const jointRadius = hind ? 4.6 : 3.5;
  const ankleRadius = hind ? 2.35 : 2.45;
  const dx = paw.x - root.x;
  const dy = paw.y - root.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / length;
  const ny = dx / length;
  ctx.beginPath();
  ctx.moveTo(root.x + nx * rootRadius, root.y + ny * rootRadius);
  ctx.quadraticCurveTo(blend(root.x, joint.x, .62) + nx * jointRadius * 1.6,
    blend(root.y, joint.y, .62) + ny * jointRadius * 1.6,
    joint.x + nx * jointRadius, joint.y + ny * jointRadius);
  ctx.quadraticCurveTo(ankle.x + nx * ankleRadius, ankle.y + ny * ankleRadius,
    paw.x + nx * 2.2, paw.y + ny * 2.2);
  ctx.lineTo(paw.x - nx * 2.2, paw.y - ny * 2.2);
  ctx.quadraticCurveTo(ankle.x - nx * ankleRadius, ankle.y - ny * ankleRadius,
    joint.x - nx * jointRadius, joint.y - ny * jointRadius);
  ctx.quadraticCurveTo(blend(root.x, joint.x, .42) - nx * jointRadius * 1.6,
    blend(root.y, joint.y, .42) - ny * jointRadius * 1.6,
    root.x - nx * rootRadius, root.y - ny * rootRadius);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(paw.x, paw.y, hind ? 4.8 : 4.5, 2.7, paw.angle, 0, fullTurn);
  ctx.fill();
}

function paintTail(ctx: CanvasRenderingContext2D, pose: CatPose) {
  const root = bodyPoint(pose, -7, -7);
  const w = pose.tailWave;
  ctx.beginPath();
  ctx.moveTo(root.x, root.y);
  if (pose.hanging) {
    const { x, y } = root;
    ctx.bezierCurveTo(x - 8, y + 7, x - 1, y + 20, x + 17 + 3 * w, y + 29);
    ctx.bezierCurveTo(x + 35 + 4 * w, y + 39, x + 31 + 7 * w, y + 58, x + 18 + 6 * w, y + 62);
  } else {
    ctx.bezierCurveTo(38, 66 + 3 * w, 35, 51 + 6 * w, 28, 34 + 7 * w);
    ctx.bezierCurveTo(22, 19 + 8 * w, 13, 10 + 8 * w, 4, 13 + 8 * w);
  }
  ctx.stroke();
}

export function paintShadowCat(ctx: CanvasRenderingContext2D, pose: CatPose, color: string) {
  const hanging = pose.hanging ?? false;
  const farHip = bodyPoint(pose, 3, 2);
  const farShoulder = hanging ? bodyPoint(pose, 48, -1) : bodyPoint(pose, 52, 3);
  const nearShoulder = bodyPoint(pose, 51, 0);
  const head = bodyPoint(pose, 70, -8);

  ctx.save();
  const opacity = ctx.globalAlpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.8;
  ctx.lineCap = "round";
  ctx.globalAlpha = opacity * .73;
  paintLimb(ctx, farHip, pose.hind[1], true, hanging);
  paintLimb(ctx, farShoulder, pose.front[1], false, hanging);
  ctx.globalAlpha = opacity;
  paintTail(ctx, pose);

  ctx.save();
  ctx.translate(pose.hip.x, pose.hip.y);
  ctx.rotate(pose.pitch);
  ctx.beginPath();
  ctx.moveTo(-13, 5);
  ctx.bezierCurveTo(-20, -8, -11, -20, 7, -19);
  ctx.bezierCurveTo(25, -22, 35, -10, 47, -13);
  ctx.bezierCurveTo(57, -14, 61, -18, 67, -11);
  ctx.bezierCurveTo(75, -3, 61, 0, 57, 8);
  ctx.bezierCurveTo(51, 14, 40, 7, 30, 9);
  ctx.bezierCurveTo(20, 11, 10, 17, 0, 16);
  ctx.quadraticCurveTo(-8, 15, -13, 5);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(pose.headPitch);
  ctx.beginPath();
  ctx.moveTo(-14, 6);
  ctx.quadraticCurveTo(-14, -2, -10, -6);
  ctx.lineTo(-9, -19);
  ctx.quadraticCurveTo(-8, -21, -6, -18);
  ctx.lineTo(-1, -12);
  ctx.lineTo(5, -11);
  ctx.lineTo(9, -17);
  ctx.quadraticCurveTo(10, -18, 10.5, -15);
  ctx.lineTo(12, -8);
  ctx.quadraticCurveTo(17, -5, 17.5, 1);
  ctx.lineTo(22, 4);
  ctx.quadraticCurveTo(23, 7, 18, 9);
  ctx.quadraticCurveTo(14, 15, 4, 14);
  ctx.quadraticCurveTo(-6, 14, -14, 6);
  ctx.fill();
  ctx.restore();

  paintLimb(ctx, pose.hip, pose.hind[0], true, hanging);
  paintLimb(ctx, nearShoulder, pose.front[0], false, hanging);
  ctx.restore();
}
