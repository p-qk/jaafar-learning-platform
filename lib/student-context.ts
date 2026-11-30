import { supabase } from "./supabase";

export type StudentProfile = {
  id: string;
  full_name: string;
  login_id: string;
};

export type ScopedProfile = {
  id: string;
  role: "student" | "guardian" | "admin";
  linked_student_id: string | null;
};

const selectionKey = "jaafar-learning-selected-student";

export async function getStudentContext(profile: ScopedProfile) {
  if (profile.role === "student") {
    return { studentId: profile.id, students: [] as StudentProfile[] };
  }
  if (profile.role === "guardian") {
    if (!profile.linked_student_id) throw new Error("لم يُربط حساب ولي الأمر بتلميذ بعد.");
    return { studentId: profile.linked_student_id, students: [] as StudentProfile[] };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, login_id")
    .eq("role", "student")
    .eq("is_active", true)
    .order("login_id");
  if (error) throw error;
  const students = (data ?? []) as StudentProfile[];
  const saved = localStorage.getItem(selectionKey);
  const studentId = students.find((student) => student.id === saved)?.id
    ?? students.find((student) => student.login_id === "jaafar")?.id
    ?? students[0]?.id;
  if (!studentId) throw new Error("لا يوجد حساب تلميذ فعّال.");
  return { studentId, students };
}

export function selectStudent(studentId: string) {
  localStorage.setItem(selectionKey, studentId);
  window.location.reload();
}
