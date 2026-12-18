import {officialWhatsApps} from "./prospect-whatsapp.ts";
import {request} from "node:https";
import {outreachRecipient} from "./prospect-outreach-policy.ts";
import {Resolver} from "node:dns/promises";
import {checkServerIdentity} from "node:tls";
import {publicSite,interpretAudit,type Brand} from "./prospecting.ts";
import {isPublicIPv4,hostOf,candidatesFromOsm,discoveryQuery,officialEmails,businessMentioned,candidatesFromOfficialSites,type Candidate,type VerifiedCandidate} from "./prospect-agent-model.ts";

const USER_AGENT="EYAGENCIA-ProspectAgent/1.0 (+https://eyagencia.com.br/)";
const MAX_HTML=512*1024;
const endpoints=["https://overpass.private.coffee/api/interpreter","https://overpass-api.de/api/interpreter","https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
export async function discover(brand:Brand,offset=0){
 const day=Math.floor(Date.now()/86400000)+offset;
 if(brand==="EYAGENCIA"&&offset===3)return discoverWikidata(day);
 try{
  const first=await discoverTile(brand,day,endpoints);
  if(first.candidates.length||brand!=="EYAGENCIA")return first.candidates;
  const second=await discoverTile(brand,day+1,[first.endpoint,...endpoints.filter(e=>e!==first.endpoint)]);
  if(second.candidates.length)return second.candidates;
 }catch(error){
  if(brand!=="EYAGENCIA"||!(error instanceof Error)||error.message!=="discovery_unavailable")throw error;
 }
 if(brand!=="EYAGENCIA")return [];
 return discoverWikidata(day);
}
// Wikidata supplies candidate names and official-site links only; all contacts
// still require independent identity, robots, DNS/TLS and official mailto checks.
async function discoverWikidata(day:number):Promise<Candidate[]>{
 const provider="query.wikidata.org";
 const offset=((day%2)+2)%2*12;
 const query=`SELECT DISTINCT ?item ?name ?site WHERE {
  VALUES ?type { wd:Q4830453 wd:Q783794 wd:Q6881511 }
  VALUES ?city { wd:Q132997 wd:Q173849 }
  ?item wdt:P159 ?city; wdt:P31 ?type; wdt:P856 ?site; rdfs:label ?name .
  FILTER(LANG(?name)="pt") FILTER(STRSTARTS(STR(?site),"https://"))
 } ORDER BY ?item LIMIT 12 OFFSET ${offset}`;
 try{
  const response=await fetch("https://query.wikidata.org/sparql?"+new URLSearchParams({query,format:"json"}),{
   headers:{"User-Agent":USER_AGENT,Accept:"application/sparql-results+json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)
  });
  if(response.status===429)throw Error("discovery_rate_limited");
  if(!response.ok)throw Error("discovery_unavailable");
  const raw=await response.text();if(raw.length>250000)throw Error("discovery_size");
  const data=JSON.parse(raw);
  if(!Array.isArray(data?.results?.bindings))throw Error("discovery_unavailable");
  if(data.results.bindings.length===0&&offset>0)return [];
  const candidates=candidatesFromOfficialSites(JSON.stringify(data.results.bindings.slice(0,12).map((b:{name?:{value?:string};site?:{value?:string}})=>({name:b.name?.value,site:b.site?.value,discovery:b.site?.value}))));
  console.info("[prospect-discovery]",{brand:"EYAGENCIA",provider,count:candidates.length});
  return candidates;
 }catch(e){
  if(e instanceof Error&&["discovery_rate_limited","discovery_size"].includes(e.message))throw e;
  console.warn("[prospect-discovery]",{brand:"EYAGENCIA",provider,reason:"discovery_unavailable"});
  throw Error("discovery_unavailable");
 }
}
async function discoverTile(brand:Brand,day:number,endpoints:string[]){
 const {tile,query}=discoveryQuery(brand,day);
 for(const endpoint of endpoints){
  const provider=new URL(endpoint).hostname;
  try{
   const res=await fetch(endpoint+"?"+new URLSearchParams({data:query}),{headers:{"User-Agent":USER_AGENT,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
   if(res.status===429)throw Error("discovery_rate_limited");
   if(!res.ok){
    console.warn("[prospect-discovery]",{brand,provider,status:res.status});
    if(res.status>=500)continue;
    throw Error("discovery_request_rejected");
   }
   const type=res.headers.get("content-type")||"";
   if(!/application\/json/i.test(type)){console.warn("[prospect-discovery]",{brand,provider,tile,reason:"non_json_response"});continue;}
   const raw=await res.text();if(raw.length>2_000_000)throw Error("discovery_size");
   const data=JSON.parse(raw);
   if(!Array.isArray(data?.elements)||data?.remark){console.warn("[prospect-discovery]",{brand,provider,reason:"incomplete_response"});continue;}
   const candidates=candidatesFromOsm(data,brand);
   console.info("[prospect-discovery]",{brand,provider,tile,count:candidates.length});
   return {candidates,endpoint};
  }catch(e){
   if(e instanceof Error&&["discovery_rate_limited","discovery_size","discovery_request_rejected"].includes(e.message))throw e;
   console.warn("[prospect-discovery]",{brand,provider,reason:e instanceof Error?e.name:"unknown"});
  }
 }
 throw Error("discovery_unavailable");
}
// Resolve and pin a public IPv4 address, keep TLS hostname verification.
// Never follow redirects, attach cookies, forward credentials or fetch images.
async function fetchPage(value:string){
 const url=new URL(publicSite(value));const resolver=new Resolver({timeout:2500,tries:1});
 const addresses=await resolver.resolve4(url.hostname);
 if(!addresses.length||addresses.some(a=>!isPublicIPv4(a)))throw Error("unsafe_dns");
 return new Promise<{status:number;body:string;type:string}>((resolve,reject)=>{
  const req=request({hostname:addresses[0],port:443,servername:url.hostname,method:"GET",path:url.pathname,headers:{Host:url.hostname,"User-Agent":USER_AGENT,Accept:"text/html,text/plain","Accept-Encoding":"identity"},agent:false,rejectUnauthorized:true,checkServerIdentity:(_host,cert)=>checkServerIdentity(url.hostname,cert)},res=>{
   const status=res.statusCode||0;const type=String(res.headers["content-type"]||"");const chunks:Buffer[]=[];let size=0;
   if(status!==200){res.destroy();resolve({status,body:"",type});return;}
   if(!/^(text\/html|text\/plain|application\/xhtml\+xml)(?:;|$)/i.test(type)||res.headers["content-encoding"]&&res.headers["content-encoding"]!=="identity"){res.destroy();reject(Error("unsupported_content"));return;}
   res.on("data",(chunk:Buffer)=>{size+=chunk.length;if(size>MAX_HTML){req.destroy(Error("page_size"));return;}chunks.push(chunk);});
   res.on("error",reject);
   res.on("end",()=>resolve({status,body:Buffer.concat(chunks).toString("utf8"),type}));
  });
  const timer=setTimeout(()=>req.destroy(Error("page_timeout")),6500);req.on("close",()=>clearTimeout(timer));req.on("error",reject);req.end();
 });
}
function robotsAllows(robots:string,path:string){
 // Deliberately conservative: respect any matching Disallow, even for other groups.
 // Wildcards/regex-like paths are skipped rather than interpreted permissively.
 for(const line of robots.split(/\r?\n/)){
  const m=line.split("#")[0].match(/^\s*disallow\s*:\s*(\S+)/i);if(!m)continue;
  if(m[1].includes("*")||m[1].includes("$")||path.startsWith(m[1]))return false;
 }
 return true;
}
function contactLinks(html:string,site:string){
 const origin=new URL(site).origin;const links=new Set<string>();
 for(const m of html.matchAll(/href\s*=\s*(["'])([^"'<>]+)\1/gi)){
  try{const url=new URL(m[2],site);if(url.origin!==origin||!/(?:^|\/)(?:contato|contact|fale-conosco|atendimento|sobre|quem-somos|sobre-nos)(?:\/|\.html?$|$)/i.test(url.pathname))continue;
   url.hash="";url.search="";const value=publicSite(url.href);if(value.length<=150&&value!==site)links.add(value);
  }catch{}
 }
 return [...links].slice(0,2);
}
export async function verifyCandidate(c:Candidate):Promise<VerifiedCandidate|null>{
 const reject=(reason:string)=>{if(c.brand==="EYAGENCIA")console.info("[prospect-validation]",{brand:c.brand,host:hostOf(c.site),reason});return null;};
 try{
  const u=new URL(c.site);
  const robots=await fetchPage(u.origin+"/robots.txt");
  if(robots.status!==200&&robots.status!==404&&robots.status!==410)return reject("robots_http_"+robots.status);
  if(!robotsAllows(robots.body,u.pathname))return reject("robots_disallow");
  const page=await fetchPage(c.site);
  if(page.status!==200)return reject("site_http_"+page.status);
  if(!businessMentioned(page.body,c.name))return reject("business_identity_not_verified");
  const first=officialEmails(page.body,c.site).find(e=>outreachRecipient(e,c.site));
  const phones=c.brand==="EYAGENCIA"?officialWhatsApps(page.body):[];
  if(first)return {...c,email:first,source:c.site,phone:phones.length===1?phones[0]:""};
  // The operator-curated source must still be on the same origin, HTTPS,
  // subject to the same DNS/TLS, robots and explicit mailto checks.
  const direct=c.discovery!==c.site&&new URL(c.discovery).origin===u.origin?c.discovery:null;
  const sources=[...new Set([...(direct?[direct]:[]),...contactLinks(page.body,c.site)])];
  for(const source of sources){
   if(!robotsAllows(robots.body,new URL(source).pathname)||hostOf(source)!==hostOf(c.site))continue;
   const contact=await fetchPage(source);
   if(contact.status!==200)continue;
   const email=officialEmails(contact.body,c.site).find(e=>outreachRecipient(e,c.site));
   if(email){const found=c.brand==="EYAGENCIA"?[...new Set([...phones,...officialWhatsApps(contact.body)])]:[];return {...c,email,source,phone:found.length===1?found[0]:""};}
  }
 }catch(e){return reject(e instanceof Error?(("code" in e&&typeof e.code==="string")?e.code:e.message.match(/^[a-z_]+$/)?e.message:e.name):"unknown");}
 return reject("no_eligible_official_email");
}
export async function auditCandidate(c:VerifiedCandidate,key:string){
 const params=new URLSearchParams({url:publicSite(c.site),strategy:"mobile",key});
 for(const category of ["performance","seo","accessibility"])params.append("category",category);
 const r=await fetch("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?"+params,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(50000)});
 if(!r.ok)throw Error(r.status===429?"pagespeed_quota":"pagespeed_unavailable");
 const data=await r.json();const final=data?.lighthouseResult?.finalDisplayedUrl||data?.lighthouseResult?.finalUrl;
 if(typeof final!=="string"||hostOf(final)!==hostOf(c.site))throw Error("pagespeed_unavailable");
 return interpretAudit(data,c.site,new Date().toISOString());
}

export async function findProspectWhatsApp(site:string,name:string,source:string){
 const u=new URL(publicSite(site));
 const robots=await fetchPage(u.origin+"/robots.txt");
 if(![200,404,410].includes(robots.status)||!robotsAllows(robots.body,u.pathname))return [];
 const home=await fetchPage(u.href);
 if(home.status!==200||!businessMentioned(home.body,name))return [];
 const numbers=new Map<string,string>();
 for(const n of officialWhatsApps(home.body))numbers.set(n,u.href);
 const links=new Set(contactLinks(home.body,u.href));
 try{const other=new URL(publicSite(source));if(other.origin===u.origin&&other.href!==u.href)links.add(other.href)}catch{}
 for(const link of links){
  if(numbers.size||!robotsAllows(robots.body,new URL(link).pathname))continue;
  try{const page=await fetchPage(link);if(page.status===200)for(const n of officialWhatsApps(page.body))numbers.set(n,link)}catch{}
 }
 return [...numbers].slice(0,6).map(([phone,source])=>({phone,source}));
}
