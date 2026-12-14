import {NextResponse} from "next/server";
import {getCrmUser} from "@/app/lib/crm-google-session";
import {readSnapshot} from "@/app/lib/crm-blob";
import {prospectRunSuffixes} from "@/app/lib/prospect-outreach-policy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
type Run={state?:string;date?:string;results?:Array<{brand?:string;discovered?:number;verified?:number;audited?:number;reason?:string}>;sentByBrand?:Record<string,number>};
const count=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0?n:0;
export async function GET(request:Request){
 if(!await getCrmUser())return json({error:"Autenticação necessária."},401);
 const brand=new URL(request.url).searchParams.get("brand");
 if(brand!=="EYAGENCIA"&&brand!=="VELO")return json({error:"Marca inválida."},400);
 const token=process.env.BLOB_READ_WRITE_TOKEN,storeId=token?.split("_")[3];
 if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))return json({error:"Armazenamento indisponível."},503);
 const days=Array.from({length:5},(_,i)=>new Date(Date.now()-i*86400000).toISOString().slice(0,10));
 const slots=days.flatMap(date=>prospectRunSuffixes.map(suffix=>({date,suffix})));
 try{
  const runs=await Promise.all(slots.map(async({date,suffix})=>{
   const snapshot=await readSnapshot<Run>("ey-crm/prospect-agent/runs/"+date+suffix+".json",{token,storeId});
   const run=snapshot?.rows[0];if(!run)return null;
   const item=run.results?.find(r=>r.brand===brand);
   if(!item&&run.state==="completed")return null;
   return {date,slot:suffix.slice(1)||"autorizados",retry:suffix==="-retry",state:run.state==="completed"?"completed":"unconfirmed",discovered:count(item?.discovered),verified:count(item?.verified),audited:count(item?.audited),sent:count(run.sentByBrand?.[brand]),reason:typeof item?.reason==="string"?item.reason.slice(0,160):"execução não confirmada"};
  }));
  return json({runs:runs.filter(Boolean)});
 }catch{return json({error:"Não foi possível verificar o histórico de execução."},503);}
}
