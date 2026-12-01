"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";

const sections = [
  ["الرئيسية", "/"],
  ["المواد والفصول", "/subjects"],
  ["جلسات الدراسة", "/sessions"],
  ["الجدول الدراسي", "/schedule"],
  ["الاختبارات", "/exams"],
  ["الملاحظات", "/notes"],
  ["الإعدادات", "/settings"],
] as const;

export default function SectionMenu({ isAdmin = false }: { isAdmin?: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return <div className="section-menu">
    <button type="button" className="section-menu-trigger" aria-label="فتح القائمة الرئيسية" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? <X size={21} /> : <Menu size={21} />}
      <span>القائمة</span>
    </button>
    {open && <>
      <button type="button" className="section-menu-backdrop" aria-label="إغلاق القائمة" onClick={() => setOpen(false)} />
      <nav className="section-menu-panel" aria-label="القائمة الرئيسية">
        {[...sections, ...(isAdmin ? [["إدارة الحسابات", "/accounts"] as const] : [])].map(([label, route]) =>
          <Link key={route} href={route} aria-current={pathname === route ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link>
        )}
      </nav>
    </>}
  </div>;
}
