"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PlatformCat from "./platform-cat";

export const loginCurtainEvent = "platform:login";
const sections = new Set(["/", "/subjects", "/sessions", "/schedule", "/exams", "/notes", "/settings", "/accounts"]);

export default function PlatformCurtain() {
  const pathname = usePathname().replace(/\/$/, "") || "/";
  const previousPath = useRef(pathname);
  const sequence = useRef(0);
  const [scene, setScene] = useState<{ id: number; direction: "down" | "left" } | null>(null);

  useEffect(() => {
    function celebrateLogin() {
      setScene({ id: ++sequence.current, direction: "down" });
    }
    window.addEventListener(loginCurtainEvent, celebrateLogin);
    return () => window.removeEventListener(loginCurtainEvent, celebrateLogin);
  }, []);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (sections.has(pathname)) setScene({ id: ++sequence.current, direction: "left" });
  }, [pathname]);

  useEffect(() => {
    if (!scene) return;
    const timeout = window.setTimeout(() => setScene(null), 900);
    return () => window.clearTimeout(timeout);
  }, [scene]);

  if (!scene) return null;

  return (
    <div key={scene.id} className={`platform-curtain platform-curtain-${scene.direction}`} aria-hidden="true">
      <div className="curtain-fabric" />
      <div className="curtain-pull">
        <span className="curtain-cord" />
        <PlatformCat className="curtain-cat" />
      </div>
    </div>
  );
}
