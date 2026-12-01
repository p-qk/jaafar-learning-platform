"use client";

import { useEffect, useRef } from "react";
import { catHeight, catStride, catWidth, paintShadowCat, stancePose, walkPose } from "../lib/shadow-cat";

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
    const silhouette = catWidth * scale;
    const rest = (width - silhouette) / 2;
    const travel = width + silhouette + 4;
    const walkTime = travel / (catStride * scale * 1.65);
    const started = performance.now();
    const staticMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const color = getComputedStyle(screen).color;
    let frame = 0;

    const draw = (time: number) => {
      const elapsed = Math.max(0, (time - started) / 1000);
      // Restart off the left edge, after the whole cat has walked off the right.
      const distance = travel * (elapsed % walkTime) / walkTime;
      const left = distance - silhouette - 2;
      context.clearRect(0, 0, width, height);
      context.save();
      context.translate(staticMotion.matches ? rest : left, height * .08);
      context.scale(scale, scale);
      paintShadowCat(context, staticMotion.matches ? stancePose() : walkPose(distance / (catStride * scale)), color);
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
