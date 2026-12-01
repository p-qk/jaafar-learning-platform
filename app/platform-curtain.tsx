"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createCurtainMotion, curtainSeconds, type CurtainDirection } from "../lib/curtain-motion";
import { paintCurtain } from "../lib/paint-curtain";
import PlatformCat, { pullCatSource } from "./platform-cat";

export const loginCurtainEvent = "platform:login";
const sections = new Set(["/", "/subjects", "/sessions", "/schedule", "/exams", "/notes", "/settings", "/accounts"]);
const reducedMotion = "(prefers-reduced-motion: reduce)";
type Scene = { id: number; direction: CurtainDirection };

function CurtainScene({ scene, onFinish }: { scene: Scene; onFinish: (id: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cat = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const screen = canvas.current;
    const actor = cat.current;
    const context = screen?.getContext("2d");
    const preference = window.matchMedia(reducedMotion);
    if (!screen || !actor || !context || preference.matches || typeof Path2D === "undefined") {
      onFinish(scene.id);
      return;
    }
    const width = screen.clientWidth;
    const height = screen.clientHeight;
    if (!width || !height) {
      onFinish(scene.id);
      return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 1.8, Math.sqrt(2_600_000 / (width * height)));
    screen.width = Math.round(width * ratio);
    screen.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const theme = getComputedStyle(document.documentElement);
    const palette = {
      shade: theme.getPropertyValue("--sidebar").trim() || "#143a32",
      fabric: theme.getPropertyValue("--hero-end").trim() || "#347060",
      seam: theme.getPropertyValue("--warm-accent").trim() || "#e2cd99",
    };
    const advance = createCurtainMotion(scene.direction, width, height);
    const startedAt = performance.now();
    const duration = curtainSeconds[scene.direction];
    let animation = 0;

    function finish() { onFinish(scene.id); }
    const draw = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      if (elapsed >= duration) {
        finish();
        return;
      }
      const frame = advance(elapsed);
      paintCurtain(context, width, height, scene.direction, frame, palette);
      actor.style.width = `${frame.actor.width}px`;
      actor.style.opacity = String(frame.actor.opacity);
      actor.style.transform = `translate3d(${frame.actor.x}px, ${frame.actor.y}px, 0) rotate(${frame.actor.angle}deg)`;
      animation = window.requestAnimationFrame(draw);
    };

    animation = window.requestAnimationFrame(draw);
    const limit = window.setTimeout(finish, duration * 1000 + 180);
    window.addEventListener("pointerdown", finish, { capture: true, passive: true });
    window.addEventListener("resize", finish);
    preference.addEventListener("change", finish);
    document.addEventListener("visibilitychange", finish);
    return () => {
      window.cancelAnimationFrame(animation);
      window.clearTimeout(limit);
      window.removeEventListener("pointerdown", finish, true);
      window.removeEventListener("resize", finish);
      preference.removeEventListener("change", finish);
      document.removeEventListener("visibilitychange", finish);
    };
  }, [scene, onFinish]);

  return (
    <div className="platform-curtain" aria-hidden="true">
      <canvas ref={canvas} className="curtain-fabric" />
      <div className="curtain-pull" ref={cat}><PlatformCat pose="pulling" /></div>
    </div>
  );
}

export default function PlatformCurtain() {
  const pathname = usePathname().replace(/\/$/, "") || "/";
  const previousPath = useRef(pathname);
  const sequence = useRef(0);
  const [scene, setScene] = useState<Scene | null>(null);

  const finishScene = useCallback((id: number) => {
    setScene((current) => current?.id === id ? null : current);
  }, []);

  const startScene = useCallback((direction: CurtainDirection) => {
    if (!window.matchMedia(reducedMotion).matches) setScene({ id: ++sequence.current, direction });
  }, []);

  useEffect(() => {
    function celebrateLogin() {
      startScene("down");
    }
    if (!window.matchMedia(reducedMotion).matches) {
      const image = new Image();
      image.src = pullCatSource;
    }
    window.addEventListener(loginCurtainEvent, celebrateLogin);
    return () => window.removeEventListener(loginCurtainEvent, celebrateLogin);
  }, [startScene]);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (sections.has(pathname)) startScene("left");
  }, [pathname, startScene]);

  return scene && <CurtainScene key={scene.id} scene={scene} onFinish={finishScene} />;
}
