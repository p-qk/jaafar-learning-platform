"use client";

import { useEffect, useRef } from "react";
import { catHeight, catWidth, paintShadowCat, standingPose, walkPose } from "../lib/shadow-cat";

const stepCycleSeconds = 1.24;

export default function CatWait({ compact = false }: { compact?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = compact ? 49 : 142;
  const height = compact ? 24 : 58;

  useEffect(() => {
    const screen = canvas.current;
    const context = screen?.getContext("2d");
    if (!screen || !context) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    screen.width = Math.round(width * dpr);
    screen.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = Math.min((width - 4) / catWidth, (height - 3) / catHeight);
    const color = getComputedStyle(screen).color;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const started = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const cycle = (now - started) / 1000 / stepCycleSeconds;
      context.clearRect(0, 0, width, height);
      context.save();
      context.translate((width - catWidth * scale) / 2, (height - catHeight * scale) / 2);
      context.scale(scale, scale);
      paintShadowCat(context, preference.matches ? standingPose() : walkPose(cycle), color);
      context.restore();
      if (!preference.matches) frame = requestAnimationFrame(draw);
    };

    const restart = () => {
      cancelAnimationFrame(frame);
      draw(performance.now());
    };
    restart();
    preference.addEventListener("change", restart);
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener("change", restart);
    };
  }, [width, height]);

  return <canvas ref={canvas} className={compact ? "cat-wait cat-wait-compact" : "cat-wait"} width={width} height={height} aria-hidden="true" />;
}
