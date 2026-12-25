"use server";

import { redirect } from "next/navigation";
import { getHiringUser } from "@/lib/hiring/guard";
import { createAuthClient } from "@/lib/supabase/auth";
import { inviteEmployee, setStaffRole } from "@/lib/work/directory";
import { addPaymentDetail, editPayCycle, removePayCycle, savePaymentDate } from "@/lib/work/payroll";
import {
  addTaskHours,
  chooseOpenTask,
  clearTaskTimesheet,
  completeOwnTask,
  createWorkTask,
  markTaskPaid,
  setMissingPrice,
  setMissingRate,
  updateWorkTask,
} from "@/lib/work/tasks";

export type WorkFormState = {
  error: string;
};

export async function signOut() {
  const supabase = await createAuthClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/work/sign-in");
}

export async function createTask(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await createWorkTask(user.id, {
    title: text(formData.get("title")),
    details: text(formData.get("details")),
    billing: text(formData.get("billing")),
    price: text(formData.get("price")),
    rate: text(formData.get("rate")),
  });
  if (error) return { error };
  redirect("/work");
}

export async function editTask(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await updateWorkTask(user.id, {
    taskId: text(formData.get("taskId")),
    title: text(formData.get("title")),
    details: text(formData.get("details")),
    billing: text(formData.get("billing")),
    price: text(formData.get("price")),
    rate: text(formData.get("rate")),
  });
  if (error) return { error };
  redirect("/work");
}

export async function chooseTask(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await chooseOpenTask(user.id, text(formData.get("taskId")));
  if (error) return { error };
  redirect("/work");
}

export async function setPrice(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await setMissingPrice(
    user.id,
    text(formData.get("taskId")),
    text(formData.get("price")),
  );
  if (error) return { error };
  redirect("/work");
}

export async function setRate(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await setMissingRate(
    user.id,
    text(formData.get("taskId")),
    text(formData.get("rate")),
  );
  if (error) return { error };
  redirect("/work");
}

export async function addHours(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await addTaskHours(
    user.id,
    text(formData.get("taskId")),
    text(formData.get("hours")),
  );
  if (error) return { error };
  redirect("/work");
}

export async function clearTimesheet(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await clearTaskTimesheet(user.id, text(formData.get("taskId")));
  if (error) return { error };
  redirect("/work");
}

export async function markPaid(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await markTaskPaid(user.id, text(formData.get("taskId")));
  if (error) return { error };
  redirect("/work");
}

export async function completeTask(formData: FormData) {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");
  await completeOwnTask(user.id, text(formData.get("taskId")));
  redirect("/work");
}

export async function inviteEmployeeAction(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await inviteEmployee(user.id, text(formData.get("email")));
  if (error) return { error };
  redirect("/work");
}

export async function setRoleAction(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await setStaffRole(
    user.id,
    text(formData.get("userId")),
    text(formData.get("role")),
  );
  if (error) return { error };
  redirect("/work");
}

export async function editCycle(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const cycleId = text(formData.get("cycleId"));
  const payDate = text(formData.get("payDate"));
  const cycleText = text(formData.get("cycle")) || text(formData.get(`cycle-${cycleId}`));
  const error = await editPayCycle(user.id, cycleId, cycleText, payDate);
  if (error) return { error };
  const month = /^\d{4}-\d{2}-\d{2}$/.test(payDate) ? payDate.slice(0, 7) : "";
  redirect(month ? `/work/payroll?month=${month}&day=${payDate}` : "/work/payroll");
}

export async function removeCycle(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const error = await removePayCycle(user.id, text(formData.get("cycleId")));
  if (error) return { error };
  redirect("/work/payroll");
}

export async function addDetail(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const payDate = text(formData.get("payDate"));
  const error = await addPaymentDetail(
    user.id,
    text(formData.get("purpose")),
    text(formData.get("amount")),
    payDate,
    text(formData.get("cycle")),
  );
  if (error) return { error };
  const month = /^\d{4}-\d{2}-\d{2}$/.test(payDate) ? payDate.slice(0, 7) : "";
  redirect(month ? `/work/payroll?month=${month}&day=${payDate}` : "/work/payroll");
}

export async function setPaymentDate(
  _state: WorkFormState,
  formData: FormData,
): Promise<WorkFormState> {
  const user = await getHiringUser();
  if (!user) redirect("/work/sign-in");

  const payDate = text(formData.get("payDate"));
  const error = await savePaymentDate(user.id, text(formData.get("paymentKey")), payDate);
  if (error) return { error };
  const month = /^\d{4}-\d{2}-\d{2}$/.test(payDate) ? payDate.slice(0, 7) : "";
  redirect(month ? `/work/payroll?month=${month}&day=${payDate}` : "/work/payroll");
}

function text(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}
