"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { phoneNotificationsEnabled } from "./phone-notifications";

export default function NotificationNudge({ userId }: { userId: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let active = true;
    phoneNotificationsEnabled(userId).then((enabled) => {
      if (active) setVisible(!enabled);
    }).catch(() => { if (active) setVisible(true); });
    return () => { active = false; };
  }, [userId]);
  if (!visible) return null;
  return <div className="notification-nudge" role="note">
    <Bell size={20} />
    <span>فعّل إشعارات الهاتف لتصلك مواعيد الجلسات وتحديثات الدراسة.</span>
    <Link href="/settings">الإعدادات</Link>
  </div>;
}
