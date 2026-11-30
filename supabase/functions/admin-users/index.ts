import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = request.headers.get("Authorization") ?? "";

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: { user } } = await callerClient.auth.getUser();
    if (!user) return response({ error: "يجب تسجيل الدخول." }, 401);

    const { data: caller } = await adminClient
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .single();

    if (!caller?.is_active || caller.role !== "admin") {
      return response({ error: "هذه العملية متاحة للمدير فقط." }, 403);
    }

    const body = await request.json();
    const action = body.action as "create" | "update" | "toggle";

    if (action === "toggle") {
      if (!body.userId || body.userId === user.id || typeof body.isActive !== "boolean") {
        return response({ error: "لا يمكن تعطيل حساب المدير الحالي." }, 400);
      }
      const { data: target } = await adminClient.from("profiles")
        .select("id, role, is_active").eq("id", body.userId).maybeSingle();
      if (!target || target.role === "admin") {
        return response({ error: "الحساب غير موجود أو لا يمكن تغيير حالة المدير." }, 400);
      }
      const { error } = await adminClient
        .from("profiles")
        .update({ is_active: Boolean(body.isActive) })
        .eq("id", body.userId);
      if (error) throw error;
      return response({ success: true });
    }

    const loginId = String(body.loginId ?? "").trim().toLowerCase();
    const fullName = String(body.fullName ?? "").trim();
    const pin = String(body.pin ?? "").trim();
    const role = String(body.role ?? "guardian");
    const relationship = String(body.relationship ?? "");
    const linkedStudentId = String(body.linkedStudentId ?? "");

    if (!/^[a-z0-9_]{3,30}$/.test(loginId)) return response({ error: "المعرّف غير صالح." }, 400);
    if (!fullName) return response({ error: "اكتب الاسم الكامل." }, 400);
    if (!['student', 'guardian', 'admin'].includes(role)) return response({ error: "نوع الحساب غير صالح." }, 400);
    if (!['self', 'brother', 'father', 'mother', 'sister'].includes(relationship)) return response({ error: "صفة الحساب غير صالحة." }, 400);
    if (role === "student" && relationship !== "self") return response({ error: "صفة التلميذ يجب أن تكون نفسه." }, 400);
    if (role === "guardian" && relationship === "self") return response({ error: "اختر صلة قرابة ولي الأمر." }, 400);
    if (role === "guardian") {
      const { data: student, error: studentError } = await adminClient.from("profiles")
        .select("id").eq("id", linkedStudentId).eq("role", "student").eq("is_active", true).maybeSingle();
      if (studentError || !student) return response({ error: "اختر التلميذ الذي يتابعه ولي الأمر." }, 400);
    }

    const email = `${loginId}@jaafar-learning.local`;

    if (action === "create") {
      if (role === "admin") return response({ error: "لا يمكن إنشاء حساب مدير آخر." }, 403);
      if (!/^\d{6}$/.test(pin)) return response({ error: "PIN يجب أن يتكون من 6 أرقام." }, 400);
      const { data, error } = await adminClient.auth.admin.createUser({ email, password: pin, email_confirm: true });
      if (error) throw error;
      try {
        const { error: profileError } = await adminClient.from("profiles").upsert({
          id: data.user.id,
          login_id: loginId,
          full_name: fullName,
          role,
          relationship,
          linked_student_id: role === "student" ? data.user.id : linkedStudentId,
          is_active: true,
        });
        if (profileError) throw profileError;
        if (role === "student") {
          const { data: templateStudent, error: templateStudentError } = await adminClient.from("profiles")
            .select("id").eq("login_id", "jaafar").maybeSingle();
          if (templateStudentError) throw templateStudentError;
          if (templateStudent) {
            const { data: template, error: templateError } = await adminClient.from("study_schedule")
              .select("day_of_week, title, description, start_time, end_time, sort_order, is_active")
              .eq("student_id", templateStudent.id);
            if (templateError) throw templateError;
            if (template?.length) {
              const { error: scheduleError } = await adminClient.from("study_schedule")
                .insert(template.map((item) => ({ ...item, student_id: data.user.id })));
              if (scheduleError) throw scheduleError;
            }
          }
        }
      } catch (creationError) {
        const { error: rollbackError } = await adminClient.auth.admin.deleteUser(data.user.id);
        if (rollbackError) {
          throw new Error("تعذر إكمال الحساب الجديد أو التراجع عنه. افحص الحسابات في Supabase قبل إعادة المحاولة.");
        }
        throw creationError;
      }
      return response({ success: true });
    }

    if (action === "update") {
      if (!body.userId) return response({ error: "الحساب غير موجود." }, 400);
      const { data: existing } = await adminClient.from("profiles")
        .select("role, login_id, full_name, relationship, linked_student_id").eq("id", body.userId).single();
      if (!existing || existing.role !== role) return response({ error: "لا يمكن تغيير نوع حساب موجود." }, 400);
      const authChanges: Record<string, string> = { email };
      if (pin) {
        if (!/^\d{6}$/.test(pin)) return response({ error: "PIN يجب أن يتكون من 6 أرقام." }, 400);
        authChanges.password = pin;
      }
      const { error: profileError } = await adminClient.from("profiles").update({
        login_id: loginId,
        full_name: fullName,
        role,
        relationship,
        linked_student_id: role === "guardian" ? linkedStudentId : role === "student" ? body.userId : null,
      }).eq("id", body.userId);
      if (profileError) throw profileError;
      const { error: authError } = await adminClient.auth.admin.updateUserById(body.userId, authChanges);
      if (authError) {
        const { error: rollbackError } = await adminClient.from("profiles").update({
          login_id: existing.login_id,
          full_name: existing.full_name,
          relationship: existing.relationship,
          linked_student_id: existing.linked_student_id,
        }).eq("id", body.userId);
        if (rollbackError) throw new Error("تعذر تحديث الدخول أو إعادة الحساب لحالته السابقة. راجع حساب المستخدم.");
        throw authError;
      }
      return response({ success: true });
    }

    return response({ error: "العملية غير معروفة." }, 400);
  } catch (error) {
    return response({ error: error instanceof Error ? error.message : "حدث خطأ غير متوقع." }, 400);
  }
});
