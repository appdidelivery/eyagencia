import {NextResponse} from "next/server";
import {getCrmUser,validCrmOrigin} from "@/app/lib/crm-google-session";
import {candidatesFromOfficialSites} from "@/app/lib/prospect-agent-model";
import {verifyCandidate} from "@/app/lib/prospect-agent-network";
import {outreachRecipient} from "@/app/lib/prospect-outreach-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
export async function POST(request:Request){
 if(!await getCrmUser())return json({error:"Acesso restrito."},401);
 if(!validCrmOrigin(request))return json({error:"Origem inválida."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"Formato inválido."},415);
 let candidate;
 try{
  const raw=await request.text();if(raw.length>2000)throw Error();
  const input=JSON.parse(raw);
  if(input.brand!=="EYAGENCIA"&&input.brand!=="VELO")throw Error();
  const item=candidatesFromOfficialSites(JSON.stringify([{name:input.name,site:input.site,discovery:input.source||input.site}]))[0];
  if(!item)throw Error();
  candidate={...item,brand:input.brand as "EYAGENCIA"|"VELO"};
 }catch{return json({error:"Informe nome e endereço HTTPS de uma empresa, com fonte no mesmo domínio."},400);}
 const verified=await verifyCandidate(candidate);
 if(!verified||!outreachRecipient(verified.email,verified.site))return json({error:"Não foi possível confirmar um e-mail comercial explícito no site oficial. Nenhum contato foi inferido."},422);
 return json({name:verified.name,site:verified.site,email:verified.email,source:verified.source});
}
