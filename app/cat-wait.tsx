"use client";

import { useEffect, useRef } from "react";
import { catHeight, catWidth, paintShadowCat, walkPose } from "../lib/shadow-cat";

export default function CatWait({ compact = false }: { compact?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = compact ? 49 : 142;
  const height = compact ? 24 : 58;

  useEffect(() => {
    const screen = canvas.current;
    const context = screen?.getContext("2d");
    if (!screen || !context) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    screen.width = width * dpr;
    screen.height = height * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = height * .84 / catHeight;
    const travel = width - catWidth * scale - 2;
    const cyclesPerSecond = 1.37;
    const walkTime = travel / (30 / .69 * scale * cyclesPerSecond);
    const legTime = walkTime + .26;
    const started = performance.now();
    const staticMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const color = getComputedStyle(screen).color;
    let frame = 0;

    const draw = (time: number) => {
      const elapsed = Math.max(0, (time - started) / 1000);
      const direction = Math.floor(elapsed / legTime) % 2 === 0 ? 1 : -1;
      const leg = Math.min(elapsed % legTime, walkTime);
      const distance = travel * leg / walkTime;
      const left = direction === 1 ? distance : travel - distance;
      context.clearRect(0, 0, width, height);
      context.save();
      context.translate(staticMotion.matches ? travel / 2 : left + (direction === -1 ? catWidth * scale : 0), height * .08);
      context.scale((staticMotion.matches ? 1 : direction) * scale, scale);
      paintShadowCat(context, walkPose(staticMotion.matches ? 0 : leg * cyclesPerSecond), color);
      context.restore();
      if (!staticMotion.matches) frame = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      draw(performance.now());
    };
    restart();
    staticMotion.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(frame);
      staticMotion.removeEventListener("change", restart);
    };
  }, [width, height]);

  return <canvas ref={canvas} className={compact ? "cat-wait cat-wait-compact" : "cat-wait"} width={width} height={height} aria-hidden="true" />;
}
