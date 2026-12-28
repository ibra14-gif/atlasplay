// Guest endpoint. Deploy only after configuring the anti-abuse check and importing real slots.
import { createClient } from "npm:@supabase/supabase-js@2";

const origin = Deno.env.get("ATLAS_ORIGIN");
const headers = {
  "Access-Control-Allow-Origin": origin || "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown) => Response.json(body, {status, headers});

Deno.serve(async req => {
  if (!origin || req.headers.get("Origin") !== origin) return reply(403, {error:"origin"});
  if (req.method === "OPTIONS") return new Response(null, {headers});
  if (req.method !== "POST") return reply(405,{error:"method"});
  const challenge = Deno.env.get("ATLAS_TURNSTILE_SECRET");
  if (!challenge || Deno.env.get("ATLAS_RESERVATIONS_ENABLED") !== "true")
    return reply(503,{error:"not_enabled"});
  if (Number(req.headers.get("content-length")) > 5500000) return reply(413,{error:"size"});
  try {
    const form = await req.formData();
    const token = form.get("challenge");
    if (typeof token !== "string" || !token) return reply(400,{error:"challenge"});
    const verified = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method:"POST",body:new URLSearchParams({secret:challenge,response:token}),
    });
    const result = await verified.json();
    if (!result.success || result.hostname !== new URL(origin).hostname) return reply(403,{error:"challenge"});
    const data = JSON.parse(String(form.get("booking")));
    if (!data || !Array.isArray(data.games) || data.games.length > 100 || typeof data.dp !== "boolean")
      return reply(400,{error:"form"});
    const client = createClient(Deno.env.get("SUPABASE_URL")!,
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      {auth:{persistSession:false,autoRefreshToken:false}});
    let path: string | null = null;
    const bucket = client.storage.from("atlas-proofs");
    if (data.dp) {
      const proof = form.get("proof");
      if (!(proof instanceof File) || proof.size > 5242880 || !["image/png","image/jpeg"].includes(proof.type))
        return reply(400,{error:"proof"});
      const signature = proof.type === "image/png" ? [137,80,78,71,13,10,26,10] : [255,216,255];
      const bytes = new Uint8Array(await proof.slice(0,8).arrayBuffer());
      if (signature.some((v,i)=>bytes[i] !== v)) return reply(400,{error:"proof"});
      path = crypto.randomUUID() + (proof.type === "image/png" ? ".png" : ".jpg");
      const upload = await bucket.upload(path,proof,{contentType:proof.type,upsert:false});
      if (upload.error) return reply(502,{error:"upload"});
    }
    const {data:receipt,error} = await client.rpc("atlas_reserve",{p_data:data,p_proof:path});
    if (!error) return reply(201,receipt);
    // Only remove a proof after a definite database rejection, never an ambiguous timeout.
    if (path && ["23505","23514","P0001","P0002","22P02","23502"].includes(error.code))
      await bucket.remove([path]);
    return error.code === "23505" ? reply(409,{error:"slot_taken"}) : reply(400,{error:"reservation"});
  } catch {
    return reply(400,{error:"request"});
  }
});
