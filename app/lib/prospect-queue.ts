import {candidatesFromOfficialSites,hostOf,type Candidate} from "./prospect-agent-model.ts";
export const QUEUE_PATH="ey-crm/prospect-agent/official-queue-v1.json";
export const QUEUE_LIMIT=80;
export function normalizeQueue(input:unknown):Candidate[]{
 if(!Array.isArray(input)||input.length>QUEUE_LIMIT)throw Error("Fila inválida ou acima do limite.");
 const result:Candidate[]=[];
 for(const item of input){
  const c=candidatesFromOfficialSites(JSON.stringify([item]))[0];
  if(!c)throw Error("Use nome e links HTTPS oficiais do mesmo domínio.");
  if(!result.some(x=>hostOf(x.site)===hostOf(c.site)))result.push(c);
 }
 return result;
}
export function combineQueue(...lists:Candidate[][]){
 const result:Candidate[]=[];const seen=new Set<string>();
 for(const c of lists.flat()){const host=hostOf(c.site);if(!host||seen.has(host))continue;seen.add(host);result.push(c);}
 return result;
}
export function candidateBatch(items:Candidate[],day:number,limit=4){if(!items.length)return [];const start=((day%items.length)+items.length)%items.length;return [...items.slice(start),...items.slice(0,start)].slice(0,limit);}
