import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";

const FIREBASE_PROJECT_ID = "chuka-comrades-app";
const FIREBASE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });
}
async function verifyPaystack(reference: string, secret: string) {
  const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.status || !result?.data) throw new Error(result?.message || "Could not verify Paystack payment.");
  return result.data;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  const token = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Sign in to Chuka Comrades first." }, 401);
  let claims: Record<string, unknown>;
  try {
    const verified = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID, algorithms: ["RS256"], clockTolerance: 5,
    });
    claims = verified.payload as Record<string, unknown>;
    if (typeof claims.sub !== "string" || !claims.sub || claims.role !== "authenticated") throw new Error("Invalid claims");
  } catch {
    return json({ error: "Your Chuka Comrades session is invalid or expired. Please sign in again." }, 401);
  }
  const userId = claims.sub as string;
  const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!url || !serviceKey || !secret) return json({ error: "Store payment service is not configured." }, 503);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Request body must be valid JSON." }, 400); }

  if (body?.action === "initialize") return json({ error: "Chuka Soko storefronts are permanently free. No subscription or payment is required." }, 410);

  if (body?.action === "verify") {
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    if (!/^soko-store-[A-Za-z0-9-]{12,80}$/.test(reference)) return json({ error: "Invalid store payment reference." }, 400);
    const { data: payment, error } = await db.from("soko_store_subscription_payments")
      .select("provider_id,owner_id,amount_subunits,currency,status")
      .eq("reference", reference).eq("owner_id", userId).maybeSingle();
    if (error || !payment) return json({ error: "Store payment not found for this account." }, 404);
    if (payment.status === "paid") return json({ success: true, already_completed: true });
    if (payment.status !== "pending") return json({ error: "This payment is no longer pending." }, 409);
    try {
      const tx = await verifyPaystack(reference, secret);
      if (tx.status !== "success" || tx.reference !== reference || tx.currency !== payment.currency ||
          Number(tx.amount) !== Number(payment.amount_subunits) ||
          tx.metadata?.purpose !== "soko_store_subscription" ||
          tx.metadata?.provider_id !== payment.provider_id || tx.metadata?.owner_id !== userId) {
        throw new Error("Paystack payment details do not match the KSh 200 store subscription.");
      }
      const { data: completion, error: completionError } = await db.rpc("complete_soko_store_subscription_payment", { p_reference: reference });
      if (completionError) throw completionError;
      return json({ success: true, ...completion });
    } catch (error) {
      return json({ success: false, error: error instanceof Error ? error.message : "Payment is not confirmed yet." }, 402);
    }
  }

  if (body?.action !== "initialize") return json({ error: "Unsupported store payment action." }, 400);
  const { data: provider, error: providerError } = await db.from("soko_provider_profiles")
    .select("id,owner_id,display_name,trial_ends_at,subscription_expires_at")
    .eq("owner_id", userId).maybeSingle();
  if (providerError || !provider) return json({ error: "Create your Chuka Soko store before renewing." }, 404);
  const { data: profile } = await db.from("profiles").select("email").eq("id", userId).maybeSingle();
  const email = profile?.email || (typeof claims.email === "string" ? claims.email : "");
  if (!email) return json({ error: "Add an email address to your Chuka Comrades account before paying." }, 400);

  const reference = "soko-store-" + crypto.randomUUID().replaceAll("-", "");
  const { error: insertError } = await db.from("soko_store_subscription_payments").insert({
    provider_id: provider.id, owner_id: userId, reference, amount_subunits: 20000, currency: "KES", status: "pending",
  });
  if (insertError) return json({ error: "Could not create your store payment. Please try again." }, 500);

  const origin = req.headers.get("origin") || "https://bluetmobcompany-glitch.github.io";
  let callbackUrl: string;
  try {
    const parsed = new URL(origin);
    const allowed = parsed.hostname === "bluetmobcompany-glitch.github.io" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (!allowed) throw new Error("Untrusted origin");
    const basePath = parsed.hostname === "bluetmobcompany-glitch.github.io" ? "/ChukaComradesApp/" : "/";
    callbackUrl = `${parsed.origin}${basePath}?store_subscription=${encodeURIComponent(reference)}#/soko`;
  } catch {
    await db.from("soko_store_subscription_payments").update({ status: "failed" }).eq("reference", reference);
    return json({ error: "Unable to create a trusted checkout return URL." }, 400);
  }

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email, amount: 20000, currency: "KES", reference, callback_url: callbackUrl,
      metadata: { purpose: "soko_store_subscription", provider_id: provider.id, owner_id: userId, store_name: provider.display_name },
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.status || !result?.data?.authorization_url) {
    await db.from("soko_store_subscription_payments").update({ status: "failed" }).eq("reference", reference);
    return json({ error: result?.message || "Paystack could not start checkout. Please try again." }, 502);
  }
  await db.from("soko_store_subscription_payments").update({
    authorization_url: result.data.authorization_url, access_code: result.data.access_code || null,
  }).eq("reference", reference);
  return json({ success: true, reference, amount_kes: 200, authorization_url: result.data.authorization_url });
});
