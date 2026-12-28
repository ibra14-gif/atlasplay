import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const origin = Deno.env.get("ATLAS_ORIGIN") || "https://atlasplay-one.vercel.app";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};
const reply = (status: number, code: string) => Response.json({code},{status,headers});
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};

Deno.serve(async req => {
  if (req.headers.get("origin") !== origin) return reply(403,"origin");
  if (req.method === "OPTIONS") return new Response(null,{headers});
  if (req.method !== "POST") return reply(405,"method");
  const authorization = req.headers.get("authorization") || "";
  const token = /^Bearer (\S+)$/i.exec(authorization)?.[1];
  if (!token) return reply(401,"session");
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || Deno.env.get("SUPABASE_ANON_KEY")!;
    const caller = createClient(url,key,{auth,global:{headers:{Authorization:authorization}}});
    const {data:{user},error} = await caller.auth.getUser(token);
    if (error || !user) return reply(401,"session");
    const role = await caller.rpc("atlas_role");
    if (role.error || role.data !== "supervisor") return reply(403,"forbidden");

    if (!req.headers.get("content-type")?.includes("application/json") || Number(req.headers.get("content-length"))>4096)
      return reply(400,"invalid");
    const input = await req.json().catch(()=>null);
    const name = typeof input?.name === "string" ? input.name.trim().replace(/\s+/g," ") : "";
    const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = input?.password;
    if (!name || name.length>100 || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return reply(400,"invalid");
    if (typeof password !== "string" || password.trim().length<12 || new TextEncoder().encode(password).length>72)
      return reply(400,"password");

    const secret = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const server = createClient(url,secret,{auth});
    const result = await server.auth.admin.createUser({
      email,password,email_confirm:true,
      app_metadata:{atlas_created_by:user.id,atlas_employee:name}
    });
    if (result.error) {
      if (["email_exists","user_already_exists"].includes(result.error.code || "")) return reply(409,"duplicate");
      if (result.error.code === "weak_password") return reply(400,"password");
      if (result.error.status === 429) return reply(429,"limit");
      return reply(422,"failed");
    }
    return reply(201,"created");
  } catch {
    return reply(503,"unavailable");
  }
});
