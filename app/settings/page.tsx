"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, Check, LockKeyhole, Palette, UserRound } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { applyTheme, isTheme, ThemeId, themes } from "../../lib/theme";
import PhoneNotifications, { removePhoneSubscription } from "../phone-notifications";
import CatWait from "../cat-wait";
import SectionMenu from "../section-menu";
import styles from "./settings.module.css";

type Profile = {
  id: string;
  full_name: string;
  login_id: string;
  role: "student" | "guardian" | "admin";
  theme: ThemeId;
  is_active: boolean;
};

const sessionKey = "jaafar-learning-session";
const roleNames = { student: "تلميذ", guardian: "ولي أمر", admin: "مدير" };

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [loginId, setLoginId] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accountMessage, setAccountMessage] = useState("");
  const [themeMessage, setThemeMessage] = useState("");

  useEffect(() => {
    async function initialize() {
      try {
        const raw = localStorage.getItem(sessionKey);
        if (!raw) throw new Error("NO_SESSION");
        const saved = JSON.parse(raw);
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: saved.accessToken, refresh_token: saved.refreshToken,
        });
        if (sessionError) throw sessionError;
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error("NO_USER");
        const { data, error } = await supabase.from("profiles")
          .select("id, full_name, login_id, role, theme, is_active").eq("id", user.id).single();
        if (error || !data?.is_active) throw new Error("NO_PROFILE");
        const nextProfile = { ...data, theme: isTheme(data.theme) ? data.theme : "forest" } as Profile;
        setProfile(nextProfile);
        setFullName(nextProfile.full_name);
        setLoginId(nextProfile.login_id);
        applyTheme(nextProfile.theme);
      } catch {
        window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
      } finally { setLoading(false); }
    }
    void initialize();
  }, []);

  async function updateSettings(payload: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("انتهت جلسة الدخول. سجّل الدخول مجددًا.");
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/account-settings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "تعذر حفظ الإعدادات.");
    return result;
  }

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const cleanName = fullName.trim();
    const cleanId = loginId.trim().toLowerCase();
    if (cleanName.length < 2 || !/^[a-z0-9_]{3,30}$/.test(cleanId)) {
      setAccountMessage("تحقق من الاسم ومعرّف ID قبل الحفظ.");
      return;
    }
    if ((cleanId !== profile.login_id || newPin) && !/^\d{6}$/.test(currentPin)) {
      setAccountMessage("اكتب رمز PIN الحالي لتغيير ID أو PIN.");
      return;
    }
    if (newPin && !/^\d{6}$/.test(newPin)) {
      setAccountMessage("رمز PIN الجديد يجب أن يتكون من 6 أرقام.");
      return;
    }
    setSaving(true); setAccountMessage("");
    try {
      const result = await updateSettings({
        fullName: cleanName, loginId: cleanId, theme: profile.theme, currentPin, newPin,
      });
      setProfile({ ...profile, full_name: result.fullName, login_id: result.loginId });
      setCurrentPin(""); setNewPin("");
      if (result.relogin) {
        setAccountMessage("تم تحديث بيانات الدخول. ستعود إلى صفحة الدخول لتستخدم ID وPIN الجديدين.");
        await removePhoneSubscription().catch(() => undefined);
        await supabase.auth.signOut().catch(() => undefined);
        localStorage.removeItem(sessionKey);
        window.setTimeout(() => { window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`; }, 1800);
      } else setAccountMessage("تم حفظ الاسم بنجاح.");
    } catch (error) {
      setAccountMessage(error instanceof Error ? error.message : "تعذر حفظ بيانات الحساب.");
    } finally { setSaving(false); }
  }

  async function chooseTheme(theme: ThemeId) {
    if (!profile || saving || profile.theme === theme) return;
    setSaving(true); setThemeMessage("");
    try {
      await updateSettings({ fullName: profile.full_name, loginId: profile.login_id, theme });
      setProfile({ ...profile, theme });
      applyTheme(theme);
      setThemeMessage("تم حفظ المظهر لهذا الحساب على جميع أجهزته.");
    } catch (error) {
      setThemeMessage(error instanceof Error ? error.message : "تعذر حفظ المظهر.");
    } finally { setSaving(false); }
  }

  if (loading || !profile) return <main className={styles.loading} role="status"><div><CatWait /><p>جارٍ تحميل الإعدادات...</p></div></main>;

  return <main className={styles.page} dir="rtl" data-study-page="settings">
    <header className={styles.header}>
      <div className="section-nav"><Link href="/" className={styles.back}><ArrowRight size={18} />الرئيسية</Link><SectionMenu isAdmin={profile.role === "admin"} /></div>
      <h1>الإعدادات</h1>
      <p>حسابك، إشعارات هاتفك، وألوان منصتك.</p>
    </header>

    <section className={styles.card} data-motion-panel>
      <div className={styles.heading}><UserRound size={22} /><div><h2>بيانات حسابك</h2><p>{roleNames[profile.role]} · التعديل يخص حسابك فقط</p></div></div>
      <form onSubmit={saveAccount} className={styles.form}>
        <label>الاسم الذي يظهر في المنصة<input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={80} required /></label>
        <label>معرّف الدخول ID<input dir="ltr" value={loginId} onChange={(event) => setLoginId(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} required /></label>
        <div className={styles.securityHeading}><LockKeyhole size={18} /><span>إذا غيّرت ID أو PIN، أدخل رمزك الحالي للتحقق.</span></div>
        <label>رمز PIN الحالي<input dir="ltr" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} value={currentPin} onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="مطلوب فقط لتغيير ID أو PIN" /></label>
        <label>رمز PIN الجديد<input dir="ltr" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="اتركه فارغًا إذا لا تريد تغييره" /></label>
        {accountMessage && <p className={styles.message} role="status">{accountMessage}</p>}
        <button type="submit" disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ بيانات الحساب"}</button>
      </form>
    </section>

    <section className={styles.card} data-motion-panel>
      <div className={styles.heading}><Palette size={22} /><div><h2>مظهر المنصة</h2><p>اختر اللون الذي ترتاح له. سيظهر على أجهزتك عند دخولك بهذا الحساب.</p></div></div>
      <div className={styles.themes} data-motion-list="volumes">
        {themes.map((theme) => <button key={theme.id} type="button" className={profile.theme === theme.id ? styles.themeSelected : styles.themeOption} onClick={() => void chooseTheme(theme.id)} disabled={saving} aria-pressed={profile.theme === theme.id}>
          <span className={styles.themePreview} style={{ background: theme.colors[1] }}><i style={{ background: theme.colors[0] }} /><b style={{ background: theme.colors[2] }} /></span>
          <span>{theme.name}</span>{profile.theme === theme.id && <Check size={18} />}
        </button>)}
      </div>
      {themeMessage && <p className={styles.message} role="status">{themeMessage}</p>}
    </section>

    <section className={styles.notifications} data-motion-panel>
      <PhoneNotifications userId={profile.id} isAdmin={profile.role === "admin"} />
    </section>
  </main>;
}
