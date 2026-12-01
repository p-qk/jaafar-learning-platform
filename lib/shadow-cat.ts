export type CatPoint = { x: number; y: number };
export type CatPose = {
  lean: number;
  lift: number;
  tail: number;
  front: [CatPoint, CatPoint];
  hind: [CatPoint, CatPoint];
};

export const catWidth = 160;
export const catHeight = 102;

export function smoothStep(start: number, end: number, time: number) {
  const fraction = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return fraction * fraction * (3 - 2 * fraction);
}

function walkFoot(time: number, offset: number, center: number): CatPoint {
  const phase = (time + offset) % 1;
  if (phase < .69) return { x: center + 15 - phase / .69 * 30, y: 94 };
  const swing = (phase - .69) / .31;
  return { x: center - 15 + 30 * smoothStep(0, 1, swing), y: 94 - 12 * Math.sin(swing * Math.PI) };
}

export function walkPose(cycle: number): CatPose {
  return {
    lean: 0,
    lift: Math.sin(cycle * 4 * Math.PI) * 1.5,
    tail: Math.sin(cycle * 2 * Math.PI) * 5,
    // A hind paw lands before the forepaw on the same side.
    front: [walkFoot(cycle, .84, 107), walkFoot(cycle, .34, 110)],
    hind: [walkFoot(cycle, 0, 55), walkFoot(cycle, .50, 57)],
  };
}

function drawLeg(ctx: CanvasRenderingContext2D, shoulder: CatPoint, foot: CatPoint, bend: number, width: number) {
  const dx = foot.x - shoulder.x;
  const dy = foot.y - shoulder.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  // Equal-length upper and lower segments meet at the elbow or hock.
  const kneeDepth = Math.sqrt(Math.max(0, 28 ** 2 - (length / 2) ** 2)) * bend;
  const joint = {
    x: shoulder.x + dx / 2 - dy / length * kneeDepth,
    y: shoulder.y + dy / 2 + dx / length * kneeDepth,
  };
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = width + 3;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(joint.x, joint.y);
  ctx.stroke();
  ctx.lineWidth = width - 2;
  ctx.beginPath();
  ctx.moveTo(joint.x, joint.y);
  ctx.lineTo(foot.x, foot.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(foot.x + 1.7, foot.y, 6.7, 4.1, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function paintShadowCat(ctx: CanvasRenderingContext2D, pose: CatPose, color: string) {
  const hip = { x: 54 - pose.lean * 3, y: 60 + pose.lift };
  const shoulder = { x: 107 - pose.lean * 8, y: 53 + pose.lift - pose.lean * 4 };
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  drawLeg(ctx, { x: shoulder.x - 3, y: shoulder.y + 2 }, pose.front[1], 1, 8);
  drawLeg(ctx, { x: hip.x + 1, y: hip.y + 1 }, pose.hind[1], -1, 9);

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
  ctx.translate(shoulder.x + 23, shoulder.y - 19);
  ctx.rotate(-pose.lean * .09);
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

  drawLeg(ctx, hip, pose.hind[0], -1, 12);
  drawLeg(ctx, shoulder, pose.front[0], 1, 10);
  ctx.restore();
}
