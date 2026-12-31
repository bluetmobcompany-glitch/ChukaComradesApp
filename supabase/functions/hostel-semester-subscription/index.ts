import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.10.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const firebaseProjectId = Deno.env.get("FIREBASE_PROJECT_ID") || "chuka-comrades-app";
const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
function nairobiDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
async function identity(req: Request) {
  const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error("Sign in is required.");
  let payload;
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    }));
  } catch {
    throw new Error("Your session has expired. Sign in again.");
  }
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Invalid account token.");
  return { uid: payload.sub, email: typeof payload.email === "string" ? payload.email.toLowerCase() : "", payload };
}
async function staffIdentity(req: Request) {
  const user = await identity(req);
  const provider = (user.payload.firebase as Record<string, unknown> | undefined)?.sign_in_provider;
  if (user.payload.email_verified !== true && provider !== "google.com") throw new Error("A verified staff account is required.");
  const { data, error } = await db.from("accommodation_staff").select("email,role,is_active")
    .eq("email", user.email).eq("is_active", true).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This account is not authorised for accommodation management.");
  return { ...user, staff: data };
}
async function activeSemester() {
  // An activated semester can accept advance subscriptions before its start date.
  // Keep the end-date guard so an expired semester cannot grant hostel access.
  const today = nairobiDate();
  const { data, error } = await db.from("hostel_semesters").select("id,name,start_date,end_date,is_active")
    .eq("is_active", true).gte("end_date", today).maybeSingle();
  if (error) throw error;
  return data;
}
async function studentStatus(uid: string) {
  const semester = await activeSemester();
  if (!semester) return { access: false, semester: null, subscription: null };
  const { data: subscription, error } = await db.from("hostel_student_subscriptions")
    .select("id,semester_id,status,amount_kes,paid_at").eq("student_id", uid)
    .eq("semester_id", semester.id).eq("status", "active").maybeSingle();
  if (error) throw error;
  return { access: Boolean(subscription), semester, subscription: subscription || null };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (req.method !== "POST") return json({ error: "POST is required." }, 405);
    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";

    if (action.startsWith("staff_")) {
      const staff = await staffIdentity(req);
      if (action === "staff_list_semesters") {
        const { data: semesters, error } = await db.from("hostel_semesters").select("*").order("start_date", { ascending: false });
        if (error) throw error;
        const rows = await Promise.all((semesters || []).map(async semester => {
          const { count, error: countError } = await db.from("hostel_student_subscriptions")
            .select("id", { count: "exact", head: true }).eq("semester_id", semester.id).eq("status", "active");
          if (countError) throw countError;
          return { ...semester, subscribed_students: count || 0 };
        }));
        return json({ semesters: rows, staff: { email: staff.email, role: staff.staff.role } });
      }
      if (action === "staff_create_semester") {
        const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
        const startDate = typeof body.start_date === "string" ? body.start_date : "";
        const endDate = typeof body.end_date === "string" ? body.end_date : "";
        if (name.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
          return json({ error: "Enter a semester name and valid start and end dates." }, 400);
        }
        const { data, error } = await db.from("hostel_semesters").insert({
          name, start_date: startDate, end_date: endDate, created_by: staff.email, is_active: false,
        }).select("*").single();
        if (error) throw error;
        return json({ success: true, semester: data });
      }
      if (action === "staff_activate_semester") {
        const semesterId = typeof body.semester_id === "string" ? body.semester_id : "";
        if (!semesterId) return json({ error: "Choose a semester to activate." }, 400);
        const { data: semester, error: readError } = await db.from("hostel_semesters").select("id,name,start_date,end_date")
          .eq("id", semesterId).maybeSingle();
        if (readError) throw readError;
        if (!semester) return json({ error: "Semester not found." }, 404);
        const { error } = await db.rpc("activate_hostel_semester", { p_semester_id: semesterId });
        if (error) throw error;
        await db.from("accommodation_activity").insert({
          staff_email: staff.email, action: "semester_activated", entity_type: "hostel_semester",
          entity_id: semesterId, details: { semester_name: semester.name, start_date: semester.start_date, end_date: semester.end_date },
        });
        return json({ success: true, semester });
      }
      return json({ error: "Unknown staff action." }, 400);
    }

    const user = await identity(req);
    if (action === "status") {
      const { data: profile, error } = await db.from("student_profiles").select("id").eq("id", user.uid).maybeSingle();
      if (error) throw error;
      return json({ access: Boolean(profile), free: true, reason: profile ? null : "student_profile_missing", semester: null, subscription: null });
    }
    if (action === "initialize" || action === "verify") {
      return json({ success: true, access: true, free: true, message: "Chuka House Connect access is free. No subscription payment is required." });
    }
    if (action === "status") {
      const { data: profile, error } = await db.from("student_profiles").select("id,email").eq("id", user.uid).maybeSingle();
      if (error) throw error;
      if (!profile) return json({ access: false, reason: "student_profile_missing", semester: null, subscription: null });
      return json(await studentStatus(user.uid));
    }
    if (action === "initialize") {
      const { data: profile, error: profileError } = await db.from("student_profiles")
        .select("id,email,full_name").eq("id", user.uid).maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.email) return json({ error: "Complete your student profile before paying the semester subscription." }, 400);
      const semester = await activeSemester();
      if (!semester) return json({ error: "The Accommodation Officer has not opened an active semester yet." }, 409);
      const current = await studentStatus(user.uid);
      if (current.access) return json({ success: true, alreadySubscribed: true, access: true });
      const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
      if (!secret) throw new Error("The existing Paystack secret is not configured in Supabase.");
      const reference = "CHUKA_HOSTEL_SUB_" + crypto.randomUUID().replaceAll("-", "");
      const { data: payment, error: paymentError } = await db.from("hostel_subscription_payments").insert({
        student_id: user.uid, semester_id: semester.id, amount_kes: 300, status: "pending", paystack_reference: reference,
      }).select("id").single();
      if (paymentError) throw paymentError;
      const response = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          email: profile.email, amount: 30000, currency: "KES", reference,
          callback_url: "https://bluetmobcompany-glitch.github.io/ChukaComradesApp/?hostel_subscription=1",
          metadata: { purpose: "hostel_semester_subscription", student_id: user.uid, semester_id: semester.id, payment_id: payment.id, semester_name: semester.name },
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.status || !result.data?.authorization_url) {
        await db.from("hostel_subscription_payments").update({ status: "failed", gateway_response: result }).eq("id", payment.id);
        throw new Error(result.message || "Paystack could not start checkout.");
      }
      await db.from("hostel_subscription_payments").update({ authorization_url: result.data.authorization_url }).eq("id", payment.id);
      return json({ success: true, authorizationUrl: result.data.authorization_url, reference, semester });
    }
    if (action === "verify") {
      const reference = typeof body.reference === "string" ? body.reference.trim() : "";
      if (!reference) return json({ error: "Payment reference is missing." }, 400);
      const { data: payment, error: paymentError } = await db.from("hostel_subscription_payments").select("*")
        .eq("paystack_reference", reference).eq("student_id", user.uid).maybeSingle();
      if (paymentError) throw paymentError;
      if (!payment) return json({ error: "This subscription payment does not belong to your account." }, 404);
      const { data: existing, error: existingError } = await db.from("hostel_student_subscriptions").select("id,status")
        .eq("student_id", user.uid).eq("semester_id", payment.semester_id).eq("status", "active").maybeSingle();
      if (existingError) throw existingError;
      if (existing) return json({ success: true, access: true, alreadyVerified: true });
      const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
      if (!secret) throw new Error("The existing Paystack secret is not configured in Supabase.");
      const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
        headers: { Authorization: `Bearer ${secret}` },
      });
      const result = await response.json();
      const transaction = result.data;
      const metadata = transaction?.metadata || {};
      if (!response.ok || !result.status || transaction?.status !== "success" ||
          Number(transaction?.amount) !== 30000 || transaction?.currency !== "KES" ||
          metadata.purpose !== "hostel_semester_subscription" || metadata.student_id !== user.uid ||
          metadata.semester_id !== payment.semester_id || String(transaction?.reference) !== reference) {
        if (payment.status !== "paid") await db.from("hostel_subscription_payments")
          .update({ status: "failed", gateway_response: result }).eq("id", payment.id);
        return json({ error: "Paystack has not confirmed the KSh 300 semester subscription. If you completed payment, retry verification before paying again." }, 402);
      }
      const paidAt = transaction.paid_at || new Date().toISOString();
      const { error: markPaidError } = await db.from("hostel_subscription_payments").update({
        status: "paid", gateway_transaction_id: String(transaction.id), gateway_response: {
          status: transaction.status, amount: transaction.amount, currency: transaction.currency,
          paid_at: transaction.paid_at, channel: transaction.channel, reference: transaction.reference,
        }, verified_at: new Date().toISOString(),
      }).eq("id", payment.id);
      if (markPaidError) throw markPaidError;
      const { error: subscriptionError } = await db.from("hostel_student_subscriptions").upsert({
        student_id: user.uid, semester_id: payment.semester_id, payment_id: payment.id,
        amount_kes: 300, status: "active", paid_at: paidAt,
      }, { onConflict: "student_id,semester_id" });
      if (subscriptionError) throw subscriptionError;
      return json({ success: true, access: true, message: "KSh 300 semester subscription verified." });
    }
    return json({ error: "Unknown subscription action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Subscription request failed.";
    const authFailure = message.includes("Sign in") || message.includes("session") || message.includes("JWT");
    return json({ error: message }, authFailure ? 401 : 400);
  }
});
