import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { tabs,parseSheet } from "./parser.mjs";

Deno.serve(async req => {
  const key = req.headers.get("x-atlas-job");
  if (req.method !== "POST" || !key || !/^[a-f0-9-]{36}$/i.test(key)) return new Response(null,{status:403});
  const client = createClient(Deno.env.get("SUPABASE_URL")!,
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    {auth:{persistSession:false,autoRefreshToken:false}});
  const {data:id,error} = await client.rpc("atlas_sheet_claim",{p_key:key});
  if (error || !id) return new Response(null,{status:403});
  const get = async (path:string) => {
    const r = await fetch("https://docs.google.com/spreadsheets/d/"+id+"/"+path,{
      signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}
    });
    if (!r.ok) throw Error("source");
    return r.text();
  };
  let names:string[];
  try {
    names=tabs(await get("edit?usp=sharing"));
    if (!names.length) throw Error("empty");
  } catch { return Response.json({error:"index"},{status:502}); }

  const updated:Record<string,number>={};
  const failed:string[]=[];
  const today = new Date(Date.now()+7*3600000);
  // Recheck yesterday (including hours 24 and 25), today, and future tabs.
  // Bootstrap recent history and revisit it once each hour.
  const {data:known}=await client.rpc("atlas_sheet_dates");
  const recent = new Set<string>((known || []).map((d:{day:string})=>d.day));
  const pending=names.filter(name=>{
    const [,day,month]=name.match(/(\d{1,2})\s*\/\s*(\d{1,2})/)!;
    const candidate=[-1,0,1].map(y=>Date.UTC(today.getUTCFullYear()+y,+month-1,+day))
      .sort((a,b)=>Math.abs(+today-a)-Math.abs(+today-b))[0];
    const age=Math.floor(+today/86400000)-candidate/86400000;
    return age<=1 || (age<=14 && (!recent.has(new Date(candidate).toISOString().slice(0,10)) || today.getUTCMinutes()<3));
  });
  async function worker() {
    while (pending.length) {
      const name=pending.shift()!;
      try {
        const csv=await get("gviz/tq?tqx=out:csv&headers=0&sheet="+encodeURIComponent(name));
        const {date,slots}=parseSheet(name,csv);
        const {error}=await client.rpc("atlas_sheet_replace",{p_day:date,p_slots:slots});
        if (error) throw Error("storage");
        updated[date]=slots.length;
      } catch { failed.push("tab"); }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return Response.json({tabs:names.length,updated,failed:failed.length},{status:failed.length?502:200});
});
