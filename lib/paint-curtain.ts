import { curtainHem, type CurtainDirection, type CurtainFrame } from "./curtain-motion";
import { walkingCatHead } from "./walking-cat";

type Palette = { shade: string; fabric: string; seam: string };

export function paintCurtain(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  direction: CurtainDirection,
  frame: CurtainFrame,
  palette: Palette,
  cat: HTMLImageElement,
) {
  context.clearRect(0, 0, width, height);
  const vertical = direction === "down";
  const fabricDepth = height + 52;
  const top = vertical ? frame.edge - fabricDepth : 0;
  const end = vertical ? width : height;
  // Wrinkles settle toward the hem and follow the weight of the moving fabric.
  const hem = (along: number) => curtainHem(frame.edge, along, frame.foldPhase, frame.flutter);

  if (frame.fabricOpacity > 0 && frame.edge > -frame.flutter && top < height + frame.flutter) {
    const edge = new Path2D();
    for (let offset = 0; offset <= end + 12; offset += 12) {
      const x = vertical ? offset : hem(offset);
      const y = vertical ? hem(offset) : offset;
      if (offset === 0) edge.moveTo(x, y);
      else edge.lineTo(x, y);
    }

    const shape = new Path2D(edge);
    if (vertical) {
      shape.lineTo(width + 12, top);
      shape.lineTo(0, top);
    } else {
      shape.lineTo(0, height + 12);
      shape.lineTo(0, 0);
    }
    shape.closePath();

    context.save();
    context.globalAlpha = frame.fabricOpacity;
    const base = context.createLinearGradient(width * .13, top, width * .91, height);
    base.addColorStop(0, palette.shade);
    base.addColorStop(.52, palette.fabric);
    base.addColorStop(1, palette.shade);
    context.fillStyle = base;
    context.fill(shape);
    context.clip(shape);

    const visibleWidth = vertical ? width : Math.max(0, Math.min(frame.edge, width));
    const pleatWidth = Math.max(21, visibleWidth / 19);
    const fabricTop = Math.max(top, 0);
    const fabricBottom = vertical ? Math.min(height, frame.edge + frame.flutter) : height;

    for (let index = -1; index < 21; index++) {
      const shoulder = pleatWidth * index;
      const x = vertical ? shoulder : visibleWidth - shoulder;
      const sway = Math.sin(frame.foldPhase + index * .63) * frame.flutter;
      const shade = context.createLinearGradient(x - pleatWidth * .68, 0, x + pleatWidth * .66, 0);
      shade.addColorStop(0, "#0000");
      shade.addColorStop(.25, "#090f14a6");
      shade.addColorStop(.46, "#090f1420");
      shade.addColorStop(.64, "#fff3cf42");
      shade.addColorStop(.83, "#fff3cf0d");
      shade.addColorStop(1, "#fff0");
      context.fillStyle = shade;
      context.beginPath();
      context.moveTo(x - pleatWidth * .7, fabricTop);
      context.bezierCurveTo(x - pleatWidth * .7 - sway, fabricTop + height * .31,
        x - pleatWidth * .7 + sway, fabricTop + height * .64, x - pleatWidth * .7 + sway * .74, fabricBottom);
      context.lineTo(x + pleatWidth * .72 + sway * .74, fabricBottom);
      context.bezierCurveTo(x + pleatWidth * .72 + sway, fabricTop + height * .64,
        x + pleatWidth * .72 - sway, fabricTop + height * .31, x + pleatWidth * .72, fabricTop);
      context.closePath();
      context.fill();
    }

    const wash = context.createLinearGradient(0, fabricTop, 0, Math.max(fabricTop + 1, fabricBottom));
    wash.addColorStop(0, "#151d2240");
    wash.addColorStop(.34, "#fff5cb1c");
    wash.addColorStop(.72, "#fff0");
    wash.addColorStop(1, "#11181960");
    context.fillStyle = wash;
    context.fillRect(0, fabricTop, width, Math.max(0, fabricBottom - fabricTop));

    // Two offset strokes read as a threaded hem instead of a solid border.
    context.strokeStyle = "#131919cf";
    context.lineWidth = 7;
    context.stroke(edge);
    context.strokeStyle = palette.seam;
    context.lineWidth = 2.2;
    context.setLineDash([4, 3]);
    context.stroke(edge);
    context.restore();
  }

  if (frame.ropeOpacity >= .01 && frame.rope.length > 1) paintRope(context, frame, palette.seam);

  const actor = frame.actor;
  if (actor.opacity < .01) return;
  context.save();
  context.translate(0, actor.y);
  context.scale(actor.scale, actor.scale);
  context.globalAlpha = actor.opacity;
  const glow = context.createRadialGradient(24, 64, 0, 24, 64, 95);
  glow.addColorStop(0, "#f6dca38c");
  glow.addColorStop(1, "#f6dca300");
  context.fillStyle = glow;
  context.fillRect(0, -31, 123, 190);
  if (cat.complete && cat.naturalWidth) {
    context.save();
    context.translate(6, 32);
    context.rotate(actor.headTilt);
    const { x, y, width: cropWidth, height: cropHeight } = walkingCatHead;
    context.drawImage(cat, x, y, cropWidth, cropHeight, -12, -38, 71, 75.7);
    context.restore();
  }

  // The shoulder stays beyond the screen. One paw rests against the edge while the other takes each pull.
  context.fillStyle = "#554a46";
  context.strokeStyle = "#362c2a";
  context.lineWidth = 1.3;
  context.beginPath();
  context.ellipse(3, 67, 10, 5.5, -.21, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.strokeStyle = "#362c2a";
  context.lineWidth = 11;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(-5, 80);
  context.quadraticCurveTo(actor.elbow.x, actor.elbow.y, actor.hand.x, actor.hand.y);
  context.stroke();
  context.strokeStyle = "#625851";
  context.lineWidth = 8.5;
  context.stroke();
  context.beginPath();
  context.ellipse(actor.hand.x + 1, actor.hand.y, 7, 5, -.2, 0, Math.PI * 2);
  context.fillStyle = "#625851";
  context.fill();
  context.beginPath();
  context.moveTo(actor.hand.x + 3.5, actor.hand.y - 2.5);
  context.quadraticCurveTo(actor.hand.x + 5.5, actor.hand.y, actor.hand.x + 3, actor.hand.y + 2.5);
  context.strokeStyle = "#3c332e";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function paintRope(context: CanvasRenderingContext2D, frame: CurtainFrame, seam: string) {
  context.save();
  context.globalAlpha = frame.ropeOpacity;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(frame.rope[0].x, frame.rope[0].y);
  for (let index = 1; index < frame.rope.length - 1; index++) {
    const point = frame.rope[index];
    const next = frame.rope[index + 1];
    context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
  }
  const tip = frame.rope[frame.rope.length - 1];
  context.lineTo(tip.x, tip.y);
  context.strokeStyle = "#463423";
  context.lineWidth = 4.1;
  context.stroke();
  context.strokeStyle = seam;
  context.lineWidth = 2.6;
  context.stroke();
  context.strokeStyle = "#fff6dc99";
  context.lineWidth = .8;
  context.setLineDash([1.2, 2.3]);
  context.stroke();
  context.restore();
}
