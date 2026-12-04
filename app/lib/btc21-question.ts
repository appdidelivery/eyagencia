import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const BTC21_ORIGIN = "https://btc21-aprenda.vercel.app";
const LIMIT_BYTES = 8192;
const HOUR = 3600000;
const GLOBAL_CAP = 12;
const SHARD_CAP = 3;
const COUNTER_ID = "btc21.rate-control-v1";
const COUNTER_TYPE = "btc21RateControl";
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const DISALLOWED_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const MODULES = ["1","2","3","4","5","6","7","final"] as const;
export type Question = { nome: string; email: string; pergunta: string; modulo: typeof MODULES[number] };
type Quota = "ok" | "limited";
type Dependencies = {
  production: () => boolean;
  consume: (address: string | null) => Promise<Quota>;
  deliver: (question: Question) => Promise<void>;
};
type Counter = { _id: string; _rev: string; _type: string; slot: number; count: number; buckets: number[] };
type InfraEnvironment = Record<string, string | undefined>;
type Fetcher = typeof fetch;

function response(status: number, body?: object, cors = false, extra?: Record<string, string>){
  return new Response(body ? JSON.stringify(body) : null, {
    status,
    headers:{
      "Cache-Control":"no-store",
      Vary:"Origin",
      ...(body ? {"Content-Type":"application/json; charset=utf-8"} : {}),
      ...(cors ? {"Access-Control-Allow-Origin":BTC21_ORIGIN} : {}),
      ...extra,
    },
  });
}

async function readBounded(req: Request): Promise<{payload?: unknown; failure?: number}> {
  const header = req.headers.get("content-length");
  if(header !== null && (!/^\d+$/.test(header) || Number(header)>LIMIT_BYTES)) return {failure:413};
  if(!req.body) return {failure:400};
  const reader=req.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let bytes=0, text="";
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>LIMIT_BYTES){void reader.cancel().catch(()=>{});return {failure:413};}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
    return {payload:JSON.parse(text)};
  }catch{return {failure:400};}
  finally{reader.releaseLock();}
}

function validQuestion(raw:unknown): Question | "trap" | null {
  if(!raw || typeof raw!=="object" || Array.isArray(raw)) return null;
  const {nome="",email,pergunta,modulo,website=""} = raw as Record<string,unknown>;
  if(typeof website !== "string" || website.length) return "trap";
  if(typeof nome!=="string" || typeof email!=="string" || typeof pergunta!=="string" || typeof modulo!=="string" || !(MODULES as readonly string[]).includes(modulo))return null;
  if(/[\r\n]/.test(nome) || /[\r\n]/.test(email) || [nome,email,pergunta].some(x=>DISALLOWED_TEXT.test(x)))return null;
  const parsed:Question={nome:nome.trim(),email:email.trim(),pergunta:pergunta.trim(),modulo:modulo as Question["modulo"]};
  if(parsed.nome.length>80 || parsed.email.length>180 || parsed.email.split("@")[0].length>64 || !EMAIL.test(parsed.email) || parsed.pergunta.length<5 || parsed.pergunta.length>1200) return null;
  return parsed;
}

const fail = (status:number, error:string, extra?:Record<string,string>)=>response(status,{ok:false,error},true,extra);
const ok = ()=>response(200,{ok:true},true);
const accepts = (request:Request)=>request.headers.get("origin")===BTC21_ORIGIN;

export function makeBtc21Handler(deps:Dependencies) {
  return {
    OPTIONS(req:Request) {
      if(!accepts(req))return response(403);
      if(req.headers.get("access-control-request-method")!=="POST")return fail(405,"metodo");
      return response(204,undefined,true,{"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600"});
    },
    async POST(req:Request) {
      if(!accepts(req))return response(403);
      if(!deps.production())return fail(503,"indisponivel");
      if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get("content-type")??""))return fail(415,"formato");
      const {payload,failure}=await readBounded(req);
      if(failure)return fail(failure,"dados_invalidos");
      const message=validQuestion(payload);
      if(message==="trap")return ok();
      if(!message)return fail(400,"dados_invalidos");
      try{
        const address=req.headers.get("x-vercel-forwarded-for")??req.headers.get("x-forwarded-for");
        if(await deps.consume(address)==="limited") return fail(429,"tente_mais_tarde",{"Retry-After":"3600"});
        await deps.deliver(message);
        return ok();
      }catch{return fail(503,"indisponivel");}
    },
  };
}

function maskNetwork(address:string|null){
  const ip=address?.split(",")[0]?.trim()??"";
  if(isIP(ip)===4) return "v4:"+ip;
  if(isIP(ip)!==6)return "unknown";
  const normalized=new URL("http://["+ip+"]/").hostname.slice(1,-1);
  if(normalized.startsWith("::ffff:")){
    const tail=normalized.slice(7).split(":").flatMap(x=>{const n=parseInt(x,16);return [n>>8,n&255];});
    return "v4:"+tail.join(".");
  }
  const [head,tail]=normalized.split("::");
  const prefix=head ? head.split(":") : [];
  if(tail!==undefined){
    const end=tail?tail.split(":"):[];
    prefix.push(...Array(8-prefix.length-end.length).fill("0"),...end);
  }
  return "v6:"+prefix.slice(0,4).join(":");
}

function sanityApi(env:InfraEnvironment){
  const proj=env.NEXT_PUBLIC_SANITY_PROJECT_ID??"", dataset=env.NEXT_PUBLIC_SANITY_DATASET??"", token=env.SANITY_API_WRITE_TOKEN;
  if(!/^[a-z0-9]{4,36}$/.test(proj) || !/^[a-z0-9_-]{1,64}$/.test(dataset) || !token)throw new Error("config");
  return {url:`https://${proj}.api.sanity.io/v2024-01-01/data`,dataset,token};
}

function decodeCounter(raw:unknown): Counter | null {
  if(raw===null) return null;
  const c=raw as Counter|undefined;
  if(!c || c._id!==COUNTER_ID || c._type!==COUNTER_TYPE || !c._rev || !Number.isSafeInteger(c.slot) || !Number.isSafeInteger(c.count) || c.count < 0 || c.count > GLOBAL_CAP || !Array.isArray(c.buckets) || c.buckets.length !== 256 || c.buckets.some(n=>!Number.isSafeInteger(n)||n<0||n>SHARD_CAP) || c.buckets.reduce((a,b)=>a+b,0)!==c.count) throw new Error("bad_counter");
  return c;
}

export function makeBtc21Quota(env:InfraEnvironment, fetcher:Fetcher=fetch, now:()=>number=Date.now) {
  let localGlobalDenySlot=-1;
  return async (address:string|null): Promise<Quota> => {
    const slot=Math.floor(now()/HOUR);
    if(localGlobalDenySlot===slot)return "limited";
    const {url,dataset,token}=sanityApi(env);
    const shard=createHmac("sha256",token).update("btc21-limit.v1:"+maskNetwork(address)).digest()[0];
    const headers={authorization:"Bearer "+token,"content-type":"application/json"};
    const query=new URL(url+"/query/"+dataset);
    query.searchParams.set("query",`*[_id=="${COUNTER_ID}"][0]{_id,_type,_rev,slot,count,buckets}`);
    for(let attempt=0;attempt<3;attempt++){
      const read=await fetcher(query,{headers,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(2500)});
      if(!read.ok)throw new Error("read");
      const current=decodeCounter((await read.json()).result);
      if(current && current.slot>slot)throw new Error("clock");
      const count=current?.slot===slot?current.count:0;
      const buckets=current?.slot===slot?[...current.buckets]:Array<number>(256).fill(0);
      if(count>=GLOBAL_CAP){localGlobalDenySlot=slot;return "limited";}
      if(buckets[shard]>=SHARD_CAP)return "limited";
      buckets[shard]++;
      const values={slot,count:count+1,buckets};
      const mutation=current ? {patch:{id:COUNTER_ID,ifRevisionID:current._rev,set:values}} : {create:{_id:COUNTER_ID,_type:COUNTER_TYPE,...values}};
      const mutate=await fetcher(url+"/mutate/"+dataset+"?visibility=sync",{
        method:"POST",headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(2500),
        body:JSON.stringify({mutations:[mutation]}),
      });
      if(mutate.ok){if(values.count>=GLOBAL_CAP)localGlobalDenySlot=slot;return "ok";}
      if(mutate.status!==409)throw new Error("mutate");
    }
    throw new Error("conflict");
  };
}
