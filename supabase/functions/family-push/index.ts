import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function allowedEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2048) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com"
      || host === "updates.push.services.mozilla.com"
      || host === "push.services.mozilla.com"
      || host === "web.push.apple.com"
      || host.endsWith(".push.apple.com")
      || host.endsWith(".notify.windows.com");
  } catch { return false; }
}

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

async function applicationServer() {
  const encodedKeys = Deno.env.get("FAMILY_VAPID_KEYS_B64");
  const keys = encodedKeys ? JSON.parse(atob(encodedKeys)) : null;
  if (!keys?.privateKey || !keys?.publicKey) throw new Error("VAPID keys are not configured");
  const vapidKeys = await webpush.importVapidKeys(keys);
  return webpush.ApplicationServer.new({
    contactInformation: "https://p-qk.github.io/jaafar-learning-platform/",
    vapidKeys,
  });
}

async function authenticatedUser(request: Request) {
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user }, error } = await caller.auth.getUser();
  if (error || !user) return null;
  const { data: profile } = await admin.from("profiles")
    .select("id, is_active").eq("id", user.id).maybeSingle();
  return profile?.is_active ? user : null;
}

async function sendQueued() {
  const { data: events, error: eventsError } = await admin.from("push_events")
    .select("id, student_id, kind, title, body, route, attempts")
    .is("sent_at", null).lte("due_at", new Date().toISOString())
    .lt("attempts", 5).order("created_at").limit(20);
  if (eventsError) throw eventsError;
  const server = await applicationServer();
  let sent = 0;

  for (const event of events ?? []) {
    const { data: profiles, error: profilesError } = await admin.from("profiles")
      .select("id, role, linked_student_id").eq("is_active", true);
    if (profilesError) throw profilesError;
    const recipients = (profiles ?? []).filter((profile) =>
      profile.id === event.student_id
      || (event.kind !== "session_late" && (
        profile.role === "admin"
        || (profile.role === "guardian" && profile.linked_student_id === event.student_id)
      ))
    ).map((profile) => profile.id);
    const { data: subscriptions, error: subscriptionsError } = recipients.length
      ? await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").in("user_id", recipients)
      : { data: [], error: null };
    if (subscriptionsError) throw subscriptionsError;
    const { data: deliveries, error: deliveriesError } = await admin.from("push_deliveries")
      .select("subscription_id").eq("event_id", event.id);
    if (deliveriesError) throw deliveriesError;
    const done = new Set((deliveries ?? []).map((item) => item.subscription_id));
    let transientFailure = false;

    for (const subscription of subscriptions ?? []) {
      if (done.has(subscription.id)) continue;
      try {
        await server.subscribe({
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        }).pushTextMessage(JSON.stringify({
          title: event.title,
          body: event.body,
          route: event.route,
        }), { ttl: 3600 });
        const { error } = await admin.from("push_deliveries").upsert({
          event_id: event.id, subscription_id: subscription.id,
        });
        if (error) throw error;
        sent++;
      } catch (error) {
        if (error instanceof webpush.PushMessageError && error.isGone()) {
          await admin.from("push_subscriptions").delete().eq("id", subscription.id);
        } else {
          console.error("Push delivery failed", event.id, subscription.id, error);
          transientFailure = true;
        }
      }
    }
    const { error: updateError } = await admin.from("push_events").update({
      attempts: event.attempts + 1,
      sent_at: transientFailure ? null : new Date().toISOString(),
    }).eq("id", event.id);
    if (updateError) throw updateError;
  }
  return { processed: events?.length ?? 0, sent };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (request.method === "GET") {
      const server = await applicationServer();
      return reply({ publicKey: await webpush.exportApplicationServerKey(server.vapidKeys) });
    }
    if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
    const body = await request.json();
    if (body.action === "send") {
      const secret = Deno.env.get("FAMILY_PUSH_CRON_SECRET");
      if (!secret || request.headers.get("x-push-secret") !== secret) return reply({ error: "Forbidden" }, 403);
      return reply(await sendQueued());
    }
    const user = await authenticatedUser(request);
    if (!user) return reply({ error: "يجب تسجيل الدخول بحساب فعّال." }, 401);
    if (body.action === "status") {
      if (!allowedEndpoint(body.endpoint)) return reply({ registered: false });
      const { data, error } = await admin.from("push_subscriptions").select("id")
        .eq("endpoint", body.endpoint).eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return reply({ registered: Boolean(data) });
    }
    if (body.action === "subscribe") {
      const subscription = body.subscription;
      if (!allowedEndpoint(subscription?.endpoint)
          || !/^[A-Za-z0-9_-]{50,256}$/.test(subscription?.keys?.p256dh ?? "")
          || !/^[A-Za-z0-9_-]{10,128}$/.test(subscription?.keys?.auth ?? "")) {
        return reply({ error: "اشتراك الإشعارات غير صالح لهذا المتصفح." }, 400);
      }
      const { error } = await admin.from("push_subscriptions").upsert({
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      }, { onConflict: "endpoint" });
      if (error) throw error;
      return reply({ success: true });
    }
    if (body.action === "unsubscribe") {
      if (!allowedEndpoint(body.endpoint)) return reply({ error: "اشتراك غير صالح." }, 400);
      const { error } = await admin.from("push_subscriptions").delete()
        .eq("endpoint", body.endpoint).eq("user_id", user.id);
      if (error) throw error;
      return reply({ success: true });
    }
    return reply({ error: "عملية غير معروفة." }, 400);
  } catch (error) {
    console.error("Family push error", error);
    return reply({ error: "تعذر تنفيذ الإشعارات الآن." }, 500);
  }
});
