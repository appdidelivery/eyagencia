import {NextResponse} from "next/server";
import {getCrmUser,validCrmOrigin} from "@/app/lib/crm-google-session";
import {readSnapshot,writeSnapshot,CrmError} from "@/app/lib/crm-blob";
import {QUEUE_PATH,QUEUE_LIMIT,normalizeQueue,combineQueue} from "@/app/lib/prospect-queue";
import {candidatesFromOfficialSites,hostOf,sameBusiness,type Candidate} from "@/app/lib/prospect-agent-model";
import type {Row} from "@/app/lib/crm-model";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
function cfg(){const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split("_")[3];if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))throw Error("storage_unavailable");return {token,storeId};}
async function view(config:ReturnType<typeof cfg>){
 const [stored,crm]=await Promise.all([readSnapshot<Candidate>(QUEUE_PATH,config),readSnapshot<Row>("ey-crm/records-v1.json",config)]);
 if(!crm)throw Error("CRM indisponível");
 const curated=candidatesFromOfficialSites(process.env.EY_PROSPECT_OFFICIAL_SITES);
 const own=normalizeQueue(stored?.rows||[]);
 const items=combineQueue(own,curated).map(c=>({name:c.name,site:c.site,discovery:c.discovery,managed:own.some(x=>hostOf(x.site)===hostOf(c.site)),registered:sameBusiness(crm.rows,c)}));
 return {items,version:stored?.version??null,remaining:items.filter(x=>!x.registered).length};
}
export async function GET(){if(!await getCrmUser())return json({error:"Acesso restrito."},401);try{return json(await view(cfg()));}catch{return json({error:"Não foi possível consultar a fila."},503);}}
export async function POST(request:Request){
 if(!await getCrmUser())return json({error:"Acesso restrito."},401);
 if(!validCrmOrigin(request))return json({error:"Origem inválida."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Formato inválido."},415);
 try{
  const raw=await request.text();if(raw.length>16000)return json({error:"Lote muito extenso."},413);
  let input;try{input=JSON.parse(raw)}catch{return json({error:"Formato inválido."},400);}
  const config=cfg(),stored=await readSnapshot<Candidate>(QUEUE_PATH,config);
  if(input.version!==(stored?.version??null))return json({error:"Fila alterada. Atualize antes de salvar."},409);
  let own=normalizeQueue(stored?.rows||[]);
  if(input.action==="add"){
   if(!Array.isArray(input.items)||input.items.length<1||input.items.length>16)return json({error:"Inclua de 1 a 16 sites por lote."},400);
   let incoming;try{incoming=normalizeQueue(input.items)}catch{return json({error:"Informe nome, site e fonte HTTPS do mesmo domínio."},400);}
   own=combineQueue(own,incoming);
   if(own.length>QUEUE_LIMIT)return json({error:"Limite de 80 sites atingido."},400);
  }else if(input.action==="remove"&&typeof input.site==="string"){const host=hostOf(input.site);if(!host)return json({error:"Site inválido."},400);own=own.filter(c=>hostOf(c.site)!==host);}
  else return json({error:"Ação inválida."},400);
  await writeSnapshot(own,config,QUEUE_PATH,stored?.version);
  const saved=await readSnapshot<Candidate>(QUEUE_PATH,config);
  if(!saved||JSON.stringify(saved.rows)!==JSON.stringify(own))throw Error("write_not_verified");
  return json(await view(config));
 }catch(e){return json({error:e instanceof CrmError&&e.status===409?"Fila alterada. Atualize antes de salvar.":"Não foi possível confirmar a alteração."},e instanceof CrmError&&e.status===409?409:503);}
}
