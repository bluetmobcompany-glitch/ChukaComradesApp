import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.10.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
const firebaseProjectId = Deno.env.get("FIREBASE_PROJECT_ID") || "chuka-comrades-app";
const firebaseJwks = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);
async function getVerifiedEmail(req: Request) {
  const token = (req.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error("Sign in is required.");
  let payload;
  try {
    ({ payload } = await jwtVerify(token, firebaseJwks, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    }));
  } catch {
    throw new Error("Invalid or expired Firebase session token. Please sign in again.");
  }
  const signedInWithGoogle = (payload.firebase as Record<string, unknown> | undefined)?.sign_in_provider === "google.com";
  if ((payload.email_verified !== true && !signedInWithGoogle) || typeof payload.email !== "string" || typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("A verified staff email is required.");
  }
  return payload.email.toLowerCase();
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const email = await getVerifiedEmail(req);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: staff, error: staffError } = await admin.from("accommodation_staff")
      .select("email,role,is_active").eq("email", email).eq("is_active", true).maybeSingle();
    if (staffError) throw staffError;
    if (!staff) return json({ error: "This account is not authorised for accommodation management." }, 403);

    if (req.method === "GET") {
      const { data: profiles, error } = await admin.from("landlord_profiles")
        .select("id,email,full_name,id_number,phone,whatsapp,id_front_path,ownership_proof_path,status,submitted_at,updated_at,review_note,reviewed_by,reviewed_at")
        .order("submitted_at", { ascending: false }).limit(200);
      if (error) throw error;
      const rows = await Promise.all((profiles || []).map(async (profile) => {
        const [idDoc, proofDoc] = await Promise.all([
          admin.storage.from("landlord-verification").createSignedUrl(profile.id_front_path, 300),
          admin.storage.from("landlord-verification").createSignedUrl(profile.ownership_proof_path, 300),
        ]);
        return { ...profile, id_front_url: idDoc.error ? null : idDoc.data.signedUrl,
          ownership_proof_url: proofDoc.error ? null : proofDoc.data.signedUrl };
      }));
      const statusCounts = await Promise.all(["pending_review","approved","rejected","needs_changes"].map(async status => {
        const { count, error: countError } = await admin.from("landlord_profiles")
          .select("id", { count:"exact", head:true }).eq("status", status);
        if (countError) throw countError;
        return [status, count || 0] as const;
      }));
      const { count: total, error: totalError } = await admin.from("landlord_profiles").select("id",{count:"exact",head:true});
      if (totalError) throw totalError;
      const { data: activity, error: activityError } = await admin.from("accommodation_activity")
        .select("id,staff_email,action,entity_type,entity_id,details,created_at")
        .order("created_at",{ascending:false}).limit(50);
      if (activityError) throw activityError;
      const { data: supportReports, error: supportError } = await admin.from("hostel_support_reports")
        .select("id,reporter_id,reporter_email,hostel_id,category,title,description,status,staff_response,responded_by,created_at,updated_at,landlord_hostels(name)")
        .order("created_at",{ascending:false}).limit(200);
      if (supportError) throw supportError;
      const {data:chukaDateReports,error:datesError}=await admin.from("chuka_date_reports")
        .select("id,reporter_id,reported_id,reason,status,created_at,reviewer_notes,reviewed_by,reviewed_at")
        .order("created_at",{ascending:false}).limit(300);
      if(datesError)throw datesError;
      const reportedIds=[...new Set((chukaDateReports||[]).map(r=>r.reported_id))];
      const {data:reportedProfiles,error:reportedProfilesError}=reportedIds.length
        ? await admin.from("chuka_date_profiles").select("user_id,display_name,age,is_active").in("user_id",reportedIds)
        : {data:[],error:null};
      if(reportedProfilesError)throw reportedProfilesError;
      const datesWithProfiles=(chukaDateReports||[]).map(report=>({...report,reported_profile:(reportedProfiles||[]).find(p=>p.user_id===report.reported_id)||null}));
      return json({ staff:{email:staff.email,role:staff.role},
        counts:{...Object.fromEntries(statusCounts),total:total||0,pending:statusCounts.find(([s])=>s==="pending_review")?.[1]||0},
        applications:rows,activity:activity||[],supportReports:supportReports||[],chukaDateReports:datesWithProfiles });
    }

    if (req.method === "POST") {
      const body = await req.json();
      if (body.action === "chuka_dates_report_update") {
        const reportId=typeof body.reportId==="string"?body.reportId:"";
        const status=typeof body.status==="string"?body.status:"";
        const reviewerNotes=typeof body.reviewerNotes==="string"?body.reviewerNotes.trim().slice(0,3000):"";
        const suspendProfile=body.suspendProfile===true;
        if(!reportId||!["open","reviewing","resolved","dismissed"].includes(status))return json({error:"Choose a valid Chuka Dates report and status."},400);
        if(suspendProfile&&!reviewerNotes)return json({error:"Add a moderation note before suspending a dating profile."},400);
        const {data:existing,error:readError}=await admin.from("chuka_date_reports").select("id,reported_id,status").eq("id",reportId).maybeSingle();
        if(readError)throw readError;
        if(!existing)return json({error:"The Chuka Dates report could not be found."},404);
        const reviewedAt=new Date().toISOString();
        const {data:updated,error:updateError}=await admin.from("chuka_date_reports").update({status,reviewer_notes:reviewerNotes||null,reviewed_by:email,reviewed_at:reviewedAt}).eq("id",reportId).select("id,status,reviewer_notes,reviewed_by,reviewed_at").single();
        if(updateError)throw updateError;
        let profileSuspended=false;
        if(suspendProfile){const {error:suspendError}=await admin.from("chuka_date_profiles").update({is_active:false,updated_at:reviewedAt}).eq("user_id",existing.reported_id);if(suspendError)throw suspendError;profileSuspended=true;}
        const {error:auditError}=await admin.from("chuka_date_moderation_activity").insert({report_id:reportId,staff_email:email,action:suspendProfile?"profile_suspended":"report_"+status,reported_user_id:existing.reported_id,details:{status,reviewer_notes:reviewerNotes||null}});
        if(auditError)throw auditError;
        return json({success:true,profileSuspended,report:{...updated,reported_profile:{is_active:!profileSuspended}}});
      }
      if (body.action === "support_report_update") {
        const reportId = typeof body.reportId === "string" ? body.reportId : "";
        const status = typeof body.status === "string" ? body.status : "";
        const response = typeof body.response === "string" ? body.response.trim().slice(0,3000) : "";
        if (!reportId || !["open","in_progress","resolved","closed"].includes(status)) {
          return json({error:"Choose a valid report and status."},400);
        }
        const {data:updated,error:updateError}=await admin.from("hostel_support_reports").update({
          status,staff_response:response||null,responded_by:email,updated_at:new Date().toISOString()
        }).eq("id",reportId).select("id,status,staff_response,responded_by,updated_at").single();
        if(updateError)throw updateError;
        const {error:auditError}=await admin.from("accommodation_activity").insert({
          staff_email:email,action:"support_report_"+status,entity_type:"hostel_support_report",entity_id:reportId,
          details:{status,response:response||null}
        });
        if(auditError)throw auditError;
        return json({success:true,report:updated});
      }
      if (body.action === "directory_search") {
        const query = typeof body.query === "string" ? body.query.trim().replace(/[^\\p{L}\\p{N}\\s/@_-]/gu, " ").slice(0, 80) : "";
        if (query.length < 2) return json({ error: "Enter at least two characters to search." }, 400);
        const pattern = "%" + query + "%";
        const [studentsResult, landlordsResult] = await Promise.all([
          admin.from("student_profiles").select("id,email,full_name,registration_number,faculty,course,year_of_study,semester,phone,whatsapp,created_at")
            .or("full_name.ilike." + pattern + ",registration_number.ilike." + pattern).order("full_name").limit(30),
          admin.from("landlord_profiles").select("id,email,full_name,id_number,phone,whatsapp,status,submitted_at,updated_at,review_note")
            .or("full_name.ilike." + pattern + ",phone.ilike." + pattern + ",whatsapp.ilike." + pattern).order("full_name").limit(30)
        ]);
        if (studentsResult.error) throw studentsResult.error;
        if (landlordsResult.error) throw landlordsResult.error;
        const students = studentsResult.data || [];
        const landlords = landlordsResult.data || [];
        const studentIds = students.map(x => x.id);
        const landlordIds = landlords.map(x => x.id);
        const [linksResult, requestsResult, hostelsResult] = await Promise.all([
          studentIds.length ? admin.from("hostel_resident_links").select("id,student_id,hostel_id,room_id,status,initiated_by,landlord_note,created_at,updated_at").in("student_id", studentIds).order("created_at", { ascending:false }).limit(150) : Promise.resolve({data:[],error:null}),
          studentIds.length ? admin.from("hostel_student_requests").select("id,student_id,hostel_id,room_type_id,request_type,status,preferred_visit_at,scheduled_visit_at,room_id,reservation_expires_at,landlord_note,payment_status,created_at,updated_at").in("student_id", studentIds).order("created_at", {ascending:false}).limit(150) : Promise.resolve({data:[],error:null}),
          landlordIds.length ? admin.from("landlord_hostels").select("id,landlord_id,name,area,landmark,status,submitted_at").in("landlord_id", landlordIds).order("submitted_at",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null})
        ]);
        for (const result of [linksResult,requestsResult,hostelsResult]) if(result.error) throw result.error;
        const hostelIds = [...new Set([...(linksResult.data||[]).map(x=>x.hostel_id),...(requestsResult.data||[]).map(x=>x.hostel_id),...(hostelsResult.data||[]).map(x=>x.id)].filter(Boolean))];
        const roomIds = [...new Set([...(linksResult.data||[]).map(x=>x.room_id),...(requestsResult.data||[]).map(x=>x.room_id)].filter(Boolean))];
        const typeIds = [...new Set((requestsResult.data||[]).map(x=>x.room_type_id).filter(Boolean))];
        const [hostelDetails,rooms,roomTypes] = await Promise.all([
          hostelIds.length ? admin.from("landlord_hostels").select("id,name,area,landmark,status,landlord_id").in("id",hostelIds) : Promise.resolve({data:[],error:null}),
          roomIds.length ? admin.from("hostel_rooms").select("id,room_number,availability,listing_status,room_type_id").in("id",roomIds) : Promise.resolve({data:[],error:null}),
          typeIds.length ? admin.from("hostel_room_types").select("id,name,hostel_id,rent_period").in("id",typeIds) : Promise.resolve({data:[],error:null})
        ]);
        for (const result of [hostelDetails,rooms,roomTypes]) if(result.error) throw result.error;
        return json({
          staff:{email:staff.email,role:staff.role},
          students:students.map(student=>({
            ...student,
            room_links:(linksResult.data||[]).filter(x=>x.student_id===student.id).map(link=>({
              ...link,hostel:(hostelDetails.data||[]).find(h=>h.id===link.hostel_id)||null,
              room:(rooms.data||[]).find(r=>r.id===link.room_id)||null
            })),
            requests:(requestsResult.data||[]).filter(x=>x.student_id===student.id).map(request=>({
              ...request,hostel:(hostelDetails.data||[]).find(h=>h.id===request.hostel_id)||null,
              room:(rooms.data||[]).find(r=>r.id===request.room_id)||null,
              room_type:(roomTypes.data||[]).find(t=>t.id===request.room_type_id)||null
            }))
          })),
          landlords:landlords.map(landlord=>({
            ...landlord,hostels:(hostelsResult.data||[]).filter(h=>h.landlord_id===landlord.id)
          }))
        });
      }
      if (body.action !== "review" || typeof body.applicationId !== "string") return json({error:"Invalid review request."},400);
      const allowed = ["approved","rejected","needs_changes"];
      if (!allowed.includes(body.status)) return json({error:"Select a valid review decision."},400);
      const note = typeof body.note === "string" ? body.note.trim().slice(0,2000) : "";
      if (body.status !== "approved" && !note) return json({error:"Add a review note for rejection or requested changes."},400);
      const {data:existing,error:readError}=await admin.from("landlord_profiles").select("id,full_name,status")
        .eq("id",body.applicationId).maybeSingle();
      if(readError)throw readError;
      if(!existing)return json({error:"The landlord application could not be found."},404);
      const reviewedAt=new Date().toISOString();
      const {data:updated,error:updateError}=await admin.from("landlord_profiles").update({
        status:body.status,review_note:note||null,reviewed_by:email,reviewed_at:reviewedAt,updated_at:reviewedAt
      }).eq("id",body.applicationId).select("id,status,review_note,reviewed_by,reviewed_at,updated_at").single();
      if(updateError)throw updateError;
      const {error:auditError}=await admin.from("accommodation_activity").insert({
        staff_email:email,action:body.status,entity_type:"landlord_application",entity_id:body.applicationId,
        details:{landlord_name:existing.full_name,previous_status:existing.status,note}
      });
      if(auditError)throw auditError;
      return json({success:true,application:updated});
    }
    return json({error:"Method not allowed."},405);
  } catch(error) {
    console.error("Accommodation manager request failed:", error);
    const message=error instanceof Error?error.message:"Unexpected server error.";
    const authFailure = message.includes("Sign in") || message.includes("verified") || message.toLowerCase().includes("session token") || message.toLowerCase().includes("jwt");
    return json({error:authFailure ? message : "The accommodation service could not complete the request. Please try again or contact the administrator."},authFailure?401:500);
  }
});
