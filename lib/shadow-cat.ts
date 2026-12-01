export type CatPoint = { x: number; y: number };
type Paw = CatPoint & { pitch: number };
export type CatPose = {
  lean: number;
  lift: number;
  tail: number;
  front: [Paw, Paw];
  hind: [Paw, Paw];
};

export const catWidth = 160;
export const catHeight = 102;
export const catStride = 44;
export const catGround = 96;
const stanceFraction = .72;

export function smoothStep(start: number, end: number, time: number) {
  const fraction = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

function walkFoot(time: number, touchdown: number, center: number, lift: number): Paw {
  const phase = time - touchdown - Math.floor(time - touchdown);
  // Shoulder-relative X cancels the root velocity through the entire support phase.
  const rest = center + catStride * stanceFraction / 2 - catStride * phase;
  if (phase <= stanceFraction) return { x: rest, y: catGround, pitch: 0 };
  const swing = (phase - stanceFraction) / (1 - stanceFraction);
  const arc = Math.sin(Math.PI * swing);
  return {
    x: rest + catStride * smoothStep(0, 1, swing),
    y: catGround - lift * arc ** 2,
    pitch: -.57 * Math.sin(2 * Math.PI * swing) * arc,
  };
}

export function walkPose(cycle: number): CatPose {
  return {
    lean: 0,
    lift: -Math.sin(cycle * 4 * Math.PI) * 1.6,
    tail: Math.sin((cycle - .13) * 2 * Math.PI) * 5.5,
    // Near hind → near fore → far hind → far fore, with overlapping support.
    front: [walkFoot(cycle, .19, 106, 11), walkFoot(cycle, .69, 109, 11)],
    hind: [walkFoot(cycle, 0, 52, 9), walkFoot(cycle, .50, 56, 9)],
  };
}

export function stancePose(): CatPose {
  return {
    lean: 0, lift: 0, tail: 0,
    front: [{ x: 103, y: catGround, pitch: 0 }, { x: 112, y: catGround, pitch: 0 }],
    hind: [{ x: 46, y: catGround, pitch: 0 }, { x: 61, y: catGround, pitch: 0 }],
  };
}

function jointBetween(root: CatPoint, tip: CatPoint, upper: number, lower: number, side: number): CatPoint {
  const dx = tip.x - root.x;
  const dy = tip.y - root.y;
  const distance = Math.max(.001, Math.hypot(dx, dy));
  const reach = Math.min(upper + lower - .001, Math.max(Math.abs(upper - lower) + .001, distance));
  const along = (upper * upper + reach * reach - lower * lower) / (2 * reach);
  const depth = Math.sqrt(Math.max(0, upper * upper - along * along)) * side;
  return { x: root.x + (along * dx - depth * dy) / distance, y: root.y + (along * dy + depth * dx) / distance };
}

function drawLeg(ctx: CanvasRenderingContext2D, root: CatPoint, paw: Paw, hind: boolean, width: number) {
  const distalLength = hind ? 12 : 6;
  const restAngle = hind ? .49 : .13;
  const angle = restAngle + paw.pitch;
  const end = {
    x: paw.x - distalLength * Math.sin(angle),
    y: paw.y - distalLength * Math.cos(angle),
  };
  const joint = jointBetween(root, end, hind ? 22 : 19, hind ? 23 : 27, hind ? -1 : 1);

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = width + (hind ? 5 : 1);
  ctx.beginPath();
  ctx.moveTo(root.x, root.y);
  ctx.lineTo(joint.x, joint.y);
  ctx.stroke();
  ctx.lineWidth = width - 3;
  ctx.beginPath();
  ctx.moveTo(joint.x, joint.y);
  ctx.lineTo(end.x, end.y);
  ctx.lineTo(paw.x, paw.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(paw.x + 1.9, paw.y, 6, 3.2, paw.pitch, 0, Math.PI * 2);
  ctx.fill();
}

export function paintShadowCat(ctx: CanvasRenderingContext2D, pose: CatPose, color: string) {
  const hip = { x: 53 - pose.lean * 5, y: 57 + pose.lift };
  const shoulder = { x: 105 - pose.lean * 8, y: 54 + pose.lift + pose.lean * 3 };
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  drawLeg(ctx, { x: shoulder.x - 1, y: shoulder.y + 3 }, pose.front[1], false, 6.5);
  drawLeg(ctx, { x: hip.x + 3, y: hip.y + 2 }, pose.hind[1], true, 7.5);

  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hip.x - 9, hip.y - 3);
  ctx.bezierCurveTo(27, 50, 27, 27 + pose.tail, 15, 25 + pose.tail);
  ctx.bezierCurveTo(4, 25 + pose.tail, 5, 13 + pose.tail, 12, 10 + pose.tail);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(hip.x - 15, hip.y + 8);
  ctx.bezierCurveTo(hip.x - 20, hip.y - 13, hip.x - 4, hip.y - 24, hip.x + 15, hip.y - 20);
  ctx.bezierCurveTo(hip.x + 35, hip.y - 19, shoulder.x - 19, shoulder.y - 8, shoulder.x - 8, shoulder.y - 17);
  ctx.quadraticCurveTo(shoulder.x + 11, shoulder.y - 23, shoulder.x + 18, shoulder.y - 1);
  ctx.bezierCurveTo(shoulder.x + 16, shoulder.y + 17, shoulder.x - 7, shoulder.y + 23, shoulder.x - 21, shoulder.y + 17);
  ctx.bezierCurveTo(hip.x + 15, hip.y + 11, hip.x + 2, hip.y + 22, hip.x - 15, hip.y + 8);
  ctx.fill();

  ctx.save();
  ctx.translate(shoulder.x + 22, shoulder.y - 19);
  ctx.rotate(pose.lean * .12 - pose.lift * .018);
  ctx.beginPath();
  ctx.moveTo(-16, 12);
  ctx.quadraticCurveTo(-23, 1, -17, -8);
  ctx.lineTo(-14, -24);
  ctx.quadraticCurveTo(-13, -27, -11, -24);
  ctx.lineTo(-3, -15);
  ctx.lineTo(4, -14);
  ctx.lineTo(11, -23);
  ctx.quadraticCurveTo(13, -24, 13, -21);
  ctx.lineTo(13, -8);
  ctx.quadraticCurveTo(17, -5, 17, 1);
  ctx.lineTo(24, 6);
  ctx.quadraticCurveTo(25, 11, 18, 12);
  ctx.quadraticCurveTo(12, 21, -8, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawLeg(ctx, hip, pose.hind[0], true, 9.5);
  drawLeg(ctx, shoulder, pose.front[0], false, 8.5);
  ctx.restore();
}
