import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const authorization = request.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return reply({ error: "يجب تسجيل الدخول." }, 401);
    const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
    const { data: { user }, error: userError } = await caller.auth.getUser();
    if (userError || !user) return reply({ error: "انتهت جلسة الدخول." }, 401);
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id, login_id, full_name, theme, is_active").eq("id", user.id).maybeSingle();
    if (profileError || !profile?.is_active) return reply({ error: "الحساب غير فعّال." }, 403);

    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim();
    const loginId = String(body.loginId ?? "").trim().toLowerCase();
    const theme = String(body.theme ?? "");
    const currentPin = String(body.currentPin ?? "");
    const newPin = String(body.newPin ?? "");
    if (fullName.length < 2 || fullName.length > 80) return reply({ error: "الاسم يجب أن يكون بين حرفين و80 حرفًا." }, 400);
    if (!/^[a-z0-9_]{3,30}$/.test(loginId)) return reply({ error: "معرّف ID غير صالح." }, 400);
    if (!["forest", "ocean", "plum", "rose", "sand"].includes(theme)) return reply({ error: "اختر لونًا متاحًا." }, 400);
    if (newPin && !/^\d{6}$/.test(newPin)) return reply({ error: "رمز PIN الجديد يجب أن يكون 6 أرقام." }, 400);

    const credentialsChanged = loginId !== profile.login_id || Boolean(newPin);
    if (credentialsChanged) {
      if (!/^\d{6}$/.test(currentPin)) return reply({ error: "اكتب رمز PIN الحالي للتحقق من هويتك." }, 400);
      const verifier = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: verified, error: verifyError } = await verifier.auth.signInWithPassword({
        email: user.email ?? `${profile.login_id}@jaafar-learning.local`,
        password: currentPin,
      });
      if (verifyError || verified.user?.id !== user.id) return reply({ error: "رمز PIN الحالي غير صحيح." }, 403);
    }

    const { data: changed, error: updateError } = await admin.from("profiles")
      .update({ full_name: fullName, login_id: loginId, theme })
      .eq("id", user.id).eq("login_id", profile.login_id)
      .select("id").maybeSingle();
    if (updateError) return reply({ error: updateError.code === "23505" ? "معرّف ID مستخدم بالفعل." : "تعذر حفظ بيانات الحساب." }, 400);
    if (!changed) return reply({ error: "تغير الحساب أثناء التعديل. حدّث الصفحة وحاول مجددًا." }, 409);

    if (credentialsChanged) {
      const authChanges: { email?: string; email_confirm?: boolean; password?: string } = {};
      if (loginId !== profile.login_id) {
        authChanges.email = `${loginId}@jaafar-learning.local`;
        authChanges.email_confirm = true;
      }
      if (newPin) authChanges.password = newPin;
      const { error: authError } = await admin.auth.admin.updateUserById(user.id, authChanges);
      if (authError) {
        const { error: rollbackError } = await admin.from("profiles").update({
          full_name: profile.full_name, login_id: profile.login_id, theme: profile.theme,
        }).eq("id", user.id);
        if (rollbackError) return reply({ error: "تعذر تحديث الدخول وإرجاع بيانات الحساب. تواصل مع المدير." }, 500);
        return reply({ error: "تعذر تغيير ID أو PIN. تحقق من أن ID غير مستخدم." }, 400);
      }
    }
    return reply({ success: true, fullName, loginId, theme, relogin: credentialsChanged });
  } catch (error) {
    console.error("Account settings error", error);
    return reply({ error: "تعذر حفظ الإعدادات الآن." }, 500);
  }
});
