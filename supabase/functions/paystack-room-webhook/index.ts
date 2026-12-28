import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function validSignature(rawBody: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)),
  );
  const expected = toHex(digest).toLowerCase();
  const supplied = signature.toLowerCase();
  if (expected.length !== supplied.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  }
  return mismatch === 0;
}

async function validSigningSecretSignature(rawBody: string, header: string, signingSecret: string) {
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === "t") { if (timestamp || !/^\\d+$/.test(value)) return false; timestamp = value; }
    else if (key === "v1") { const colon = value.indexOf(":"); if (colon > 0) signatures.push(value.slice(colon + 1)); }
  }
  if (!timestamp || !signatures.length || Math.abs(Math.floor(Date.now()/1000)-Number(timestamp))>300) return false;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(signingSecret),{name:"HMAC",hash:"SHA-512"},false,["sign"]);
  const digest=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+"."+rawBody)));
  const expected=toHex(digest).toLowerCase();
  return signatures.some(s=>{if(!/^[0-9a-f]{128}$/i.test(s)||s.length!==expected.length)return false;let mismatch=0;for(let i=0;i<expected.length;i++)mismatch|=expected.charCodeAt(i)^s.toLowerCase().charCodeAt(i);return mismatch===0;});
}

async function verifyWithPaystack(secret: string, reference: string) {
  const response = await fetch(
    "https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference),
    { headers: { Authorization: `Bearer ${secret}` } },
  );
  const result = await response.json();
  if (!response.ok || !result.status) {
    throw new Error(result.message || "Paystack transaction verification failed.");
  }
  return result.data;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);

  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!secret) return json({ error: "Payment service is not configured." }, 500);

  const rawBody = await req.text();
  const signedHeader = req.headers.get("Paystack-Signature") || "";
  const legacySignature = req.headers.get("x-paystack-signature") || "";
  const signingSecret = Deno.env.get("PAYSTACK_WEBHOOK_SECRET") || "";
  let signatureValid = false;
  if (signedHeader && signingSecret) signatureValid = await validSigningSecretSignature(rawBody,signedHeader,signingSecret);
  else if (legacySignature) signatureValid = await validSignature(rawBody,legacySignature,secret);
  if (!signatureValid) return json({error:"Invalid Paystack signature or signing secret is not configured."},401);
  try {
    const event = JSON.parse(rawBody);
    const reference = String(event?.data?.reference || "");
    if (String(event?.event||"").startsWith("refund.")) {
      const transactionReference=String(event?.data?.transaction_reference||"");
      const refundReference=String(event?.data?.refund_reference||"");
      let q=db.from("event_ticket_refunds").select("order_reference,amount_subunits,currency");
      q=refundReference?q.eq("refund_reference",refundReference):q.eq("order_reference",transactionReference);
      const {data:refund,error:lookupError}=await q.maybeSingle();
      if(lookupError)throw lookupError;
      if(!refund||!transactionReference.startsWith("events-tkt-"))return json({received:true,ignored:true});
      if(refund.order_reference!==transactionReference||(event?.data?.currency&&event.data.currency!==refund.currency)||(event?.data?.amount!=null&&Number(event.data.amount)!==Number(refund.amount_subunits)))return json({error:"Refund notification does not match the event ticket refund record."},400);
      const refundStatus=String(event.event).slice("refund.".length);
      const {error:updateError}=await db.rpc("complete_event_ticket_refund",{p_order_reference:refund.order_reference,p_status:refundStatus,p_paystack_refund_id:event?.data?.id==null?null:String(event.data.id)});
      if(updateError)throw updateError;
      return json({received:true,event_ticket_refund:true,status:refundStatus});
    }
    if(event?.event!=="charge.success")return json({received:true,ignored:true});
    if(reference.startsWith("events-tkt-")){
      const {data:order,error:orderError}=await db.from("event_ticket_orders").select("id,amount_subunits,currency,status").eq("reference",reference).maybeSingle();
      if(orderError)throw orderError;
      if(!order)return json({error:"Event ticket order is not available yet; retry webhook."},500);
      if(order.status==="paid"||order.status==="free")return json({received:true,already_completed:true,events:true});
      if(order.status!=="pending")return json({received:true,ignored:true,events:true});
      const verified=await verifyWithPaystack(secret,reference);
      if(verified.status!=="success"||verified.reference!==reference||verified.currency!==order.currency||Number(verified.amount)!==Number(order.amount_subunits))return json({error:"Verified transaction does not match the event ticket order."},400);
      const {data:completion,error:completionError}=await db.rpc("complete_event_ticket_order",{p_reference:reference,p_paystack_transaction_id:String(verified.id)});
      if(completionError)throw completionError;
      return json({received:true,paid:true,events:true,order:completion});
    }

    // Manually paid KSh 200 Soko storefront subscriptions.
    if (/^soko-store-[A-Za-z0-9-]{12,80}$/.test(reference)) {
      const { data: payment, error: lookupError } = await db
        .from("soko_store_subscription_payments")
        .select("provider_id,owner_id,amount_subunits,currency,status")
        .eq("reference", reference)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!payment) return json({ error: "Store subscription payment is not available yet; retry webhook." }, 500);
      if (payment.status === "paid") return json({ received: true, already_completed: true, soko_store: true });
      if (payment.status !== "pending") return json({ received: true, ignored: true });
      const verified = await verifyWithPaystack(secret, reference);
      if (
        verified.status !== "success" || verified.reference !== reference ||
        verified.currency !== payment.currency || Number(verified.amount) !== Number(payment.amount_subunits) ||
        verified.metadata?.purpose !== "soko_store_subscription" ||
        verified.metadata?.provider_id !== payment.provider_id ||
        verified.metadata?.owner_id !== payment.owner_id
      ) {
        return json({ error: "Verified transaction does not match the KSh 200 store subscription." }, 400);
      }
      const { data: completion, error: completionError } = await db.rpc(
        "complete_soko_store_subscription_payment", { p_reference: reference },
      );
      if (completionError) throw completionError;
      return json({ received: true, paid: true, soko_store: true, subscriptionExpiresAt: completion?.subscription_expires_at });
    }

    // Chuka Soko listing and buyer-request payments share this webhook with room payments.
    // Each payment is matched against its own pending database record before publication.
    const isSokoRequest = reference.startsWith("soko-request-");
    const isSokoListing = /^soko-[A-Za-z0-9-]{12,80}$/.test(reference);
    if (isSokoRequest || isSokoListing) {
      const table = isSokoRequest ? "soko_request_payments" : "soko_payments";
      const { data: sokoPayment, error: sokoLookupError } = await db
        .from(table)
        .select("amount_subunits,currency,status")
        .eq("reference", reference)
        .maybeSingle();
      if (sokoLookupError) throw sokoLookupError;
      if (!sokoPayment) return json({ error: "Soko payment record is not available yet; retry webhook." }, 500);
      if (sokoPayment.status === "paid") return json({ received: true, already_completed: true, soko: true });
      if (sokoPayment.status !== "pending") return json({ received: true, ignored: true });

      const verified = await verifyWithPaystack(secret, reference);
      if (
        verified.status !== "success" ||
        verified.reference !== reference ||
        verified.currency !== sokoPayment.currency ||
        Number(verified.amount) !== Number(sokoPayment.amount_subunits)
      ) {
        return json({ error: "Verified transaction does not match the expected Soko payment." }, 400);
      }

      const rpc = isSokoRequest ? "complete_soko_request_payment" : "complete_soko_listing_payment";
      const { data: completion, error: completionError } = await db.rpc(rpc, { p_reference: reference });
      if (completionError) throw completionError;
      return json({
        received: true,
        paid: true,
        soko: true,
        ...(isSokoRequest ? { requestId: completion?.request_id } : { listingId: completion?.listing_id }),
      });
    }

    if (!reference.startsWith("CHUKA_ROOM_")) {
      return json({ received: true, ignored: true });
    }

    const verified = await verifyWithPaystack(secret, reference);
    if (
      verified.status !== "success" ||
      Number(verified.amount) !== 20000 ||
      verified.currency !== "KES"
    ) {
      return json({ error: "Verified transaction does not match the KSh 200 room listing fee." }, 400);
    }

    const { data: charge, error: lookupError } = await db
      .from("room_listing_charges")
      .select("*")
      .eq("paystack_reference", reference)
      .maybeSingle();

    if (lookupError) throw lookupError;
    if (!charge) {
      // Return a retryable response: Paystack may deliver the webhook before
      // the checkout initialization response has finished saving its reference.
      return json({ error: "Room listing charge is not available yet; retry webhook." }, 500);
    }

    if (
      Number(charge.amount_kes) !== 200 ||
      verified.metadata?.room_id !== charge.room_id ||
      verified.metadata?.landlord_id !== charge.landlord_id ||
      verified.metadata?.charge_id !== charge.id ||
      verified.metadata?.purpose !== "room_listing"
    ) {
      return json({ error: "Payment metadata does not match the room listing." }, 400);
    }

    const now = new Date().toISOString();
    const { error: updateChargeError } = await db
      .from("room_listing_charges")
      .update({ status: "paid", paid_at: charge.paid_at || now, updated_at: now })
      .eq("id", charge.id);
    if (updateChargeError) throw updateChargeError;

    if (charge.room_id) {
      const { error: publishError } = await db
        .from("hostel_rooms")
        .update({ listing_status: "published", updated_at: now })
        .eq("id", charge.room_id);
      if (publishError) throw publishError;
    }

    return json({ received: true, paid: true, roomPublished: Boolean(charge.room_id) });
  } catch (error) {
    // Non-2xx makes Paystack retry the webhook. The update operations above are
    // idempotent, so a retry cannot create a second charge or room.
    return json({
      error: error instanceof Error ? error.message : "Webhook processing failed.",
    }, 500);
  }
});
