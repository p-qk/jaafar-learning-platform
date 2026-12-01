"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { supabase } from "../lib/supabase";

const functionUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/family-push`;
const ownerKey = "educational-platform-push-owner";

function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const padded = (value + "=".repeat((4 - value.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const decoded = atob(padded);
  const buffer = new ArrayBuffer(decoded.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

async function accessToken() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) return session.access_token;
  const raw = localStorage.getItem("jaafar-learning-session");
  if (!raw) throw new Error("سجّل الدخول أولًا.");
  const saved = JSON.parse(raw);
  const { data, error } = await supabase.auth.setSession({
    access_token: saved.accessToken, refresh_token: saved.refreshToken,
  });
  if (error || !data.session) throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
  return data.session.access_token;
}

async function pushRequest(action: string, extra: Record<string, unknown>) {
  const response = await fetch(functionUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await accessToken()}`,
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    },
    body: JSON.stringify({ action, ...extra }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "تعذر تحديث إشعارات الهاتف.");
  return result;
}

export async function phoneNotificationsEnabled(userId: string) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return false;
  if (Notification.permission !== "granted" || localStorage.getItem(ownerKey) !== userId) return false;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;
  const status = await pushRequest("status", { endpoint: subscription.endpoint });
  return Boolean(status.registered);
}

export async function removePhoneSubscription() {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    try {
      await pushRequest("unsubscribe", { endpoint: subscription.endpoint });
    } finally {
      await subscription.unsubscribe();
    }
  } finally {
    localStorage.removeItem(ownerKey);
  }
}

export async function detachForeignPhoneSubscription(userId: string) {
  const owner = localStorage.getItem(ownerKey);
  if (!owner || owner === userId) return;
  try {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      await subscription?.unsubscribe();
    }
  } finally {
    localStorage.removeItem(ownerKey);
  }
}

export default function PhoneNotifications({ userId, isAdmin }: { userId: string; isAdmin: boolean }) {
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setSupported(false);
      return;
    }
    phoneNotificationsEnabled(userId).then(setEnabled)
      .catch(() => { setEnabled(false); setMessage("تعذر التحقق من حالة الإشعارات الآن."); });
  }, [userId]);

  async function enable() {
    setMessage("");
    if (!supported || !("Notification" in window) || !("PushManager" in window))
      return setMessage("الإشعارات غير متاحة في هذا المتصفح. على iPhone ثبّت الموقع على الشاشة الرئيسية أولًا.");
    setBusy(true);
    try {
      const permission = Notification.permission === "granted"
        ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage("لم تُمنح المنصة إذن الإشعارات. يمكنك تغييره من إعدادات الجهاز.");
        return;
      }
      const response = await fetch(functionUrl, { headers: {
        Authorization: `Bearer ${await accessToken()}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      } });
      const config = await response.json();
      if (!response.ok || !config.publicKey) throw new Error("تعذر إعداد الإشعارات الآن.");
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(config.publicKey),
      });
      await pushRequest("subscribe", { subscription: subscription.toJSON() });
      localStorage.setItem(ownerKey, userId);
      setEnabled(true);
      setMessage("تم تفعيل إشعارات الهاتف لهذا الحساب على هذا الجهاز.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تفعيل الإشعارات.");
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMessage("");
    try {
      await removePhoneSubscription();
      setEnabled(false);
      setMessage("تم إيقاف إشعارات الهاتف على هذا الجهاز.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إيقاف الإشعارات.");
    } finally { setBusy(false); }
  }

  return <section className="phone-push-card">
    <div><strong>إشعارات الهاتف</strong><p>{isAdmin ? "تنبيهات التلاميذ والجلسات والاختبارات والملاحظات" : "الجلسات والاختبارات والملاحظات الخاصة بعائلتك"}، حتى عند إغلاق المنصة.</p>
      {message && <small role="status">{message}</small>}
      {!supported && <small>على iPhone افتح المنصة من أيقونتها على الشاشة الرئيسية.</small>}
    </div>
    <button type="button" disabled={busy || !supported} onClick={enabled ? disable : enable}>
      {enabled ? <BellOff size={17} /> : <Bell size={17} />}
      {busy ? "جارٍ التحديث..." : enabled ? "إيقاف الإشعارات" : "تفعيل الإشعارات"}
    </button>
  </section>;
}
