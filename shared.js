import {atlasAPI} from "./supabase/client.mjs";
import {url,publishableKey} from "./supabase/project.mjs";

export const client = window.supabase.createClient(url,publishableKey,{
  auth:{storage:sessionStorage,persistSession:true,detectSessionInUrl:false}
});
export const api = atlasAPI(client);
export function gameNames(b) { return b.gameTitles || []; }
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
