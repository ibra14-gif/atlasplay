import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const origin = Deno.env.get("ATLAS_ORIGIN") || "https://atlasplay-one.vercel.app";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: unknown) => Response.json(body,{status,headers});

Deno.serve(async req => {
  if (req.headers.get("origin") !== origin) return reply(403,{error:"origin"});
  if (req.method === "OPTIONS") return new Response(null,{headers});
  if (req.method !== "POST") return reply(405,{error:"method"});
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
  if (!Object.values(keys).includes(req.headers.get("apikey"))) return reply(401,{error:"key"});
  if (!req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 12000) return reply(400,{error:"size"});
  const data = await req.json().catch(()=>null);
  if (!data || !Array.isArray(data.games) || data.games.length > 100 ||
      !data.games.every((g:unknown)=>typeof g === "string" && g.length<=90) ||
      !["name","phone","memberDetail","feedback","requestId","date","roomId"].every(k=>typeof data[k]==="string") ||
      ![data.vipRoom,data.start,data.duration].every(Number.isInteger) ||
      !/^(0|[+]?62)8[0-9]{7,13}$/.test(data.phone) || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
      data.name.trim().length<2 || data.name.length>100 || data.feedback.length>300 || data.memberDetail.length>60)
    return reply(400,{error:"form"});
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const client = createClient(Deno.env.get("SUPABASE_URL")!,
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {auth:{persistSession:false,autoRefreshToken:false}});
  const {data:result,error} = await client.rpc("atlas_wa_request",{p_data:data,p_address:ip});
  if (error?.code === "23505") return reply(409,{error:"slot"});
  if (error) return reply(400,{error:"form"});
  if (result.error) return reply(result.error==="limit"?429:409,result);
  return reply(200,result);
});
