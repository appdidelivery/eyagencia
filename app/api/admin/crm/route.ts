import {searchQuery,collect,duplicate} from "@/app/lib/lead-board";
import {whatsappNumber} from "@/app/lib/prospect-whatsapp";
import {findProspectWhatsApp} from "@/app/lib/prospect-agent-network";
export const maxDuration=75;
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { modules, clientOptional, validDate, validPeriod, todayBR, canGenerate, companyOf, type Kind, type Row, type Item, type Company } from "@/app/lib/crm-model";
import { getCrmUser, validCrmOrigin } from "@/app/lib/crm-google-session";
import { prospectBlocked, publicSite } from "@/app/lib/prospecting";
import { CrmError, readSnapshot, writeSnapshot } from "@/app/lib/crm-blob";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RecordData=Row;
const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
function json(data:unknown,status=200){return NextResponse.json(data,{status,headers});}
function errorResponse(err:unknown){return err instanceof CrmError?json({error:err.message},err.status):json({error:"CRM temporariamente indisponível. Nenhum dado foi confirmado como salvo."},503);}

async function authorize(request:Request):Promise<string>{
 const user=await getCrmUser();
 if(!user)throw new CrmError("Entre com sua conta Google.",401);
 if(request.method==="POST"&&!validCrmOrigin(request))throw new CrmError("Origem da solicitação inválida.",403);
 return user.sub;
}

const pathname="ey-crm/records-v1.json";
function blobConfig(){
 const token=process.env.BLOB_READ_WRITE_TOKEN;
 const storeId=token?.split("_")[3];
 if(!token||!storeId||!/^[A-Za-z0-9]+$/.test(storeId))throw new CrmError("Armazenamento privado não configurado.",503);
 return {token,storeId};
}
async function readBlob(path=pathname):Promise<{rows:RecordData[];version:string}|null>{
 return readSnapshot<RecordData>(path,blobConfig());
}
async function writeBlob(rows:RecordData[],version?:string,path=pathname){
 return writeSnapshot(rows,blobConfig(),path,version);
}
const archivePath="ey-crm/contract-import-v1.json";
type Snapshot={rows:RecordData[];version:string;notice?:string};
function mergeRows(original:RecordData[],imported:RecordData[]){
 const rows=[...original];
 for(const item of imported){
  if(rows.some(r=>r.id===item.id||(item.url&&r.url===item.url)))continue;
  if(item.kind!=="client"&&!rows.some(r=>r.id===item.clientId&&r.kind==="client"))continue;
  rows.push(item);
 }
 return rows;
}
// Keep the existing editable snapshot untouched. Import is an independent,
// create-only private archive and cannot block a successful authenticated read.
async function withArchive(current:Snapshot):Promise<Snapshot>{
 let imported:RecordData[]=[];
 const raw=process.env.EY_CRM_CONTRACT_IMPORT_V1;
 try{
  if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))imported=parsed;}
 }catch{console.warn("[crm-archive] invalid configuration");}
 let notice:string|undefined;
 try{
  const stored=await readBlob(archivePath);
  if(stored)imported=stored.rows;
  else if(imported.length){
   try{await writeBlob(imported,undefined,archivePath);}
   catch{const raced=await readBlob(archivePath);if(raced)imported=raced.rows;else throw Error("archive not stored");}
   const verified=await readBlob(archivePath);if(!verified)throw Error("archive not verified");imported=verified.rows;
  }
 }catch{notice="A biblioteca de contratos está disponível pela configuração privada; a cópia no armazenamento ainda não foi confirmada.";console.warn("[crm-archive] persistence not confirmed");}
 return {rows:mergeRows(current.rows,imported),version:current.version,notice};
}
async function load():Promise<Snapshot>{
 const existing=await readBlob();if(existing)return withArchive(existing);
 const initial=process.env.EY_CRM_INITIAL_DATA;
 if(!initial)throw new CrmError("Importação inicial não configurada.",503);
 const rows=JSON.parse(initial);if(!Array.isArray(rows)||!rows.length)throw new CrmError("Importação inicial inválida.",503);
 try{await writeBlob(rows);}catch(err){const raced=await readBlob();if(raced)return withArchive(raced);throw err;}
 const saved=await readBlob();if(!saved)throw new CrmError("Não foi possível confirmar a importação inicial.",503);return withArchive(saved);
}
function validate(input:unknown,rows:RecordData[],existing?:Row):Item{
 if(!input||typeof input!=="object")throw new CrmError("Registro inválido.",400);
 const v=input as Record<string,unknown>;
 const string=(key:string,max:number,optional=false)=>{const x=v[key];if(x===undefined&&optional)return "";if(typeof x!=="string"||x.length>max)throw new CrmError("Campo inválido: "+key,400);return x.trim();};
 const kind=string("kind",20) as Kind;
 if(!Object.prototype.hasOwnProperty.call(modules,kind))throw new CrmError("Tipo inválido.",400);
 const title=string("title",180),clientId=string("clientId",100),unit=string("unit",150),status=string("status",50),date=string("date",10),notes=string("notes",5000),url=string("url",1000);
 if(!title||!(modules[kind].statuses as readonly string[]).includes(status)|| (kind==="client"?clientId!=="":clientId?!rows.some(r=>r.id===clientId&&r.kind==="client"):!clientOptional.has(kind)))throw new CrmError("Revise o título, cliente e status.",400);
 const company=string("company",20,true) as Company;
 if(!["","EYAGENCIA","VELO"].includes(company))throw new CrmError("Empresa inválida.",400);
 const period=string("period",7,true),paidDate=string("paidDate",10,true),startDate=string("startDate",10,true),endDate=string("endDate",10,true);
 for(const d of [date,paidDate,startDate,endDate])if(d&&!validDate(d))throw new CrmError("Data inválida.",400);
 if(period&&!validPeriod(period))throw new CrmError("Competência inválida.",400);
 if(startDate&&endDate&&endDate<startDate)throw new CrmError("Fim anterior ao início.",400);
 if(url){try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)throw Error()}catch{throw new CrmError("Use um link HTTPS sem credenciais.",400)}}
 const amountCents=v.amountCents;
 if(typeof amountCents!=="number"||!Number.isSafeInteger(amountCents)||amountCents<0||amountCents>10000000000)throw new CrmError("Valor inválido.",400);
 const recurring=v.recurring===true;
 const priority=string("priority",20,true)||"normal";
 if(!["baixa","normal","alta","urgente"].includes(priority))throw new CrmError("Prioridade inválida.",400);
 const email=string("email",180,true),phone=string("phone",50,true),owner=string("owner",150,true),service=string("service",250,true),source=string("source",150,true),nextAction=string("nextAction",500,true),time=string("time",5,true),referenceId=string("referenceId",100,true);
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new CrmError("E-mail inválido.",400);
 const consentDate=kind==="prospect"?(v.consentDate===undefined?existing?.consentDate||"":string("consentDate",10,true)):"";
 const consentEvidence=kind==="prospect"?(v.consentEvidence===undefined?existing?.consentEvidence||"":string("consentEvidence",1000,true)):"";
 const consentAddress=consentDate&&consentEvidence?email.toLowerCase():"";
 if(consentDate||consentEvidence){
  if(!consentDate||!validDate(consentDate)||consentDate>todayBR()||consentEvidence.length<15||!email)throw new CrmError("Registre a data válida e a evidência da autorização prévia do destinatário.",400);
  if(existing?.consentAddress&&existing.consentAddress!==consentAddress&&consentEvidence===existing.consentEvidence)throw new CrmError("E-mail alterado: retire a autorização anterior e registre nova evidência para este endereço.",400);
 }
 if(kind==="prospect"&&status==="aprovado"&&(!consentDate||!consentEvidence))throw new CrmError("A aprovação de envio exige autorização prévia do destinatário, não apenas e-mail público.",400);
 const followUpDate=v.followUpDate===undefined?(existing?.followUpDate||""):string("followUpDate",10,true);
 if(followUpDate&&(!validDate(followUpDate)||kind!=="prospect"))throw new CrmError("Data de retorno inválida.",400);
 if(kind==="prospect"){
  const manual=company==="EYAGENCIA"&&existing?.createdBy!=="agent:prospect";
  if(!company||!source||(!manual&&(!notes||!email||!url))||(manual&&!email&&!whatsappNumber(phone)&&!url))throw new CrmError("Informe a fonte e um contato comercial ou site válido.",400);
  if(manual&&(!existing||existing.phone!==phone||existing.url!==url||existing.title!==title)&&duplicate(rows,{title,url,source,email,phone},existing?.id))throw new CrmError("Empresa já cadastrada ou bloqueada. Confira o histórico.",409);
  try{if(url)publicSite(url);publicSite(source);}catch{throw new CrmError("Informe fontes HTTPS públicas válidas.",400);}
  if(!existing){if(status!=="em revisão"||prospectBlocked(rows,email))throw new CrmError("Contato duplicado, ativo ou bloqueado. Revise o histórico.",409);}
  if(existing&&existing.company!==company)throw new CrmError("A marca de uma oportunidade existente não pode ser alterada.",409);
  if(existing?.status==="não contatar"&&(status!=="não contatar"||email.toLowerCase()!==(existing.email||"").toLowerCase()))throw new CrmError("Oposição registrada: mantenha o bloqueio de contato.",409);
  if(existing&&email.toLowerCase()!==(existing.email||"").toLowerCase()&&prospectBlocked(rows,email,existing.id))throw new CrmError("Contato duplicado ou bloqueado.",409);
 }
 if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new CrmError("Horário inválido.",400);
 if(["monthly","expense","payment"].includes(kind)&&!period)throw new CrmError("Informe a competência do lançamento; não confunda histórico com previsão.",400);
 if((kind==="payment"&&status==="recebido"||kind==="expense"&&status==="paga")&&!paidDate)throw new CrmError("Informe a data efetiva da movimentação confirmada.",400);
 if(kind==="contract"&&recurring&&(!startDate||amountCents<=0))throw new CrmError("Contrato recorrente exige valor mensal e início de vigência.",400);
 if(referenceId){
  const ref=rows.find(r=>r.id===referenceId);
  if(!ref||!((kind==="monthly"&&ref.kind==="contract")||(kind==="payment"&&ref.kind==="monthly")||(kind==="expense"&&ref.kind==="expense"))||ref.clientId!==clientId||ref.id===existing?.id)throw new CrmError("Vínculo financeiro inválido.",400);
  const refCompany=companyOf(ref,rows), effectiveCompany=company||rows.find(r=>r.kind==="client"&&r.id===clientId)?.company||"";
  if(refCompany!==effectiveCompany)throw new CrmError("Empresas do vínculo não coincidem. Classifique os registros de origem primeiro.",400);
  if(kind==="monthly"||kind==="expense"){
   if(rows.some(r=>r.id!==existing?.id&&r.kind===kind&&r.period===period&&r.referenceId===referenceId))throw new CrmError("Já existe lançamento dessa recorrência para a competência.",409);
   if(!existing&&!canGenerate(rows,ref,period))throw new CrmError("Recorrência não disponível nessa competência.",409);
  }
  if(kind==="payment"&&ref.status==="cancelada")throw new CrmError("Mensalidade cancelada.",400);
  if(kind==="payment"&&status==="recebido"&&sumReceived(rows,referenceId,existing?.id)+amountCents>ref.amountCents)throw new CrmError("Recebimento excede o saldo do lançamento. Revise os valores.",400);
 }
 if(existing&&rows.some(r=>r.referenceId===existing.id)&&(existing.clientId!==clientId||companyOf(existing,rows)!==(company||rows.find(r=>r.kind==="client"&&r.id===clientId)?.company||"")))throw new CrmError("Registro possui vínculos; revise a empresa e o cliente antes de alterar.",400);
 if(kind==="monthly"&&existing&&sumReceived(rows,existing.id)>amountCents)throw new CrmError("Valor menor que os recebimentos vinculados.",400);
 if(kind==="monthly"&&existing&&status==="cancelada"&&rows.some(r=>r.kind==="payment"&&r.referenceId===existing.id&&r.status==="recebido"))throw new CrmError("Revise recebimentos vinculados antes de cancelar.",400);
 return {kind,title,clientId,unit,status,date,notes,url,amountCents,company,period,paidDate,startDate,endDate,recurring,referenceId,owner,priority,email,phone,service,source,nextAction,followUpDate:["convertido","descartado","não contatar","respondeu"].includes(status)?"":followUpDate,time,consentDate,consentEvidence,consentAddress};
}
function sumReceived(rows:Row[],id:string,exclude?:string){return rows.filter(r=>r.kind==="payment"&&r.referenceId===id&&r.id!==exclude&&r.status==="recebido").reduce((n,r)=>n+r.amountCents,0)}
export async function GET(request:Request){
 try{await authorize(request);return json(await load());}catch(err){return errorResponse(err);}
}
export async function POST(request:Request){
 try{
  const uid=await authorize(request);
  if(!request.headers.get("content-type")?.startsWith("application/json"))throw new CrmError("Formato inválido.",415);
  const raw=await request.text();if(raw.length>20000)throw new CrmError("Registro muito extenso.",413);
  let payload;try{payload=JSON.parse(raw);}catch{throw new CrmError("JSON inválido.",400);}
  const current=await load();
  if(payload.action==="search-businesses"){
   const {city,uf,segment}=payload;
   if(typeof city!=="string"||typeof uf!=="string"||typeof segment!=="string")throw new CrmError("Dados inválidos.",400);
   let query;try{query=searchQuery(segment,city.trim(),uf)}catch{throw new CrmError("Revise segmento, município e UF.",400)}
   for(const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"]){
    try{
     const response=await fetch(endpoint+"?"+new URLSearchParams({data:query}),{headers:{"User-Agent":"EYAGENCIA-ProspectAgent/1.0 (+https://eyagencia.com.br/)",Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(22000)});
     if(response.status===429)break;
     if(!response.ok)continue;
     const raw=await response.text();if(raw.length>2500000)continue;
     const data=JSON.parse(raw);
     if(!data.remark&&Array.isArray(data.elements))return json(collect(data.elements,segment,city.trim(),uf,current.rows));
    }catch{}
   }
   throw new CrmError("Busca pública temporariamente indisponível. Tente novamente ou cadastre uma empresa manualmente.",503);
  }
  if(payload.action==="find-whatsapp"){
   const row=current.rows.find(r=>r.id===payload.id&&r.kind==="prospect"&&r.company==="EYAGENCIA"&&["em revisão","aprovado"].includes(r.status));
   if(!row||!row.url)return json({phones:[]});
   return json({phones:await findProspectWhatsApp(row.url,row.title,row.source||"").catch(()=>[])});
  }
  if(payload.version!==current.version)throw new CrmError("Outra alteração ocorreu. Recarregue o painel antes de salvar.",409);
  if(payload.action==="import-businesses"){
   if(!Array.isArray(payload.items)||!payload.items.length||payload.items.length>10)throw new CrmError("Selecione de 1 a 10 empresas por vez.",400);
   const rows=[...current.rows],ids:string[]=[],now=new Date().toISOString();
   for(const raw of payload.items){
    if(raw?.kind!=="prospect"||raw.company!=="EYAGENCIA"||raw.status!=="em revisão"||raw.consentDate||raw.consentEvidence||!/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/.test(raw.source))throw new CrmError("Fonte de captação inválida.",400);
    const item=validate(raw,rows);
    const id=randomUUID();ids.push(id);
    rows.push({...item,id,createdBy:uid,updatedBy:uid,createdAt:now,updatedAt:now});
   }
   await writeBlob(rows,current.version);
   const saved=await readBlob();
   if(!saved||!ids.every(id=>saved.rows.some(row=>row.id===id)))throw new CrmError("Recarregue o painel para confirmar a gravação.",503);
   return json(await withArchive(saved));
  }
  const id=payload.id===null?randomUUID():payload.id;
  if(typeof id!=="string"||id.length>100)throw new CrmError("Identificador inválido.",400);
  const index=current.rows.findIndex(r=>r.id===id);
  const existing=index>=0?current.rows[index]:undefined;
  const item=validate(payload.item,current.rows,existing);
  if(payload.id!==null&&(index===-1||current.rows[index].kind!==item.kind))throw new CrmError("Registro não encontrado ou tipo alterado.",404);
  const now=new Date().toISOString();
  const record={...existing,...item,id,createdAt:existing?.createdAt||now,createdBy:existing?.createdBy||uid,updatedAt:now,updatedBy:uid,consentRecordedBy:item.consentDate&&item.consentEvidence?uid:""};
  const rows=[...current.rows];if(index>=0)rows[index]=record;else rows.push(record);
  await writeBlob(rows,current.version);
  const saved=await readBlob();if(!saved)throw new CrmError("Não foi possível confirmar a gravação.",503);
  const confirmed=saved.rows.find(r=>r.id===id);
  if(!confirmed||confirmed.updatedAt!==now||confirmed.updatedBy!==uid||Object.entries(item).some(([key,value])=>confirmed[key as keyof Row]!==value))throw new CrmError("Não foi possível confirmar a alteração. Atualize o painel antes de tentar novamente.",409);
  return json(await withArchive(saved));
 }catch(err){return errorResponse(err);}
}
