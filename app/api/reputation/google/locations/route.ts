import { NextResponse } from "next/server";
import { getGoogleAccessToken } from "@/app/lib/reputation-google-session";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Account = {name: string; accountName?: string; type?: string};
type Location = {name?: string; title?: string; storeCode?: string; categories?: {primaryCategory?: {displayName?: string}}; storefrontAddress?: {locality?: string; administrativeArea?: string}};
const accountPattern = /^accounts\/\d+$/;
const locationPattern = /^locations\/\d+$/;
const headers = {"Cache-Control":"private, no-store"};
export async function GET() {
 try {
  const token = await getGoogleAccessToken();
  const accounts = new Map<string, Account>();
  const warnings: string[] = [];
  async function paginated<T>(endpoint: string, key: string, params: Record<string,string>, maxPages: number) {
   const items: T[] = []; let pageToken = "";
   for (let i=0;i<maxPages;i++){
    const url=new URL(endpoint);
    for(const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
    if(pageToken)url.searchParams.set("pageToken",pageToken);
    const response=await fetch(url,{headers:{authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error("Google API HTTP "+response.status+" ("+key+")");
    const data=await response.json();
    items.push(...(Array.isArray(data[key])?data[key]:[]));
    pageToken=typeof data.nextPageToken==="string"?data.nextPageToken:"";
    if(!pageToken)return {items,truncated:false};
   }
   return {items,truncated:true};
  }
  const base="https://mybusinessaccountmanagement.googleapis.com/v1/accounts";
  const first=await paginated<Account>(base,"accounts",{pageSize:"20"},25);
  for(const account of first.items)if(accountPattern.test(account.name))accounts.set(account.name,account);
  if(first.truncated)warnings.push("Há mais contas do que o limite desta consulta.");
  const visited=new Set<string>();
  for(const account of accounts.values()){
   if(!["ORGANIZATION","USER_GROUP"].includes(account.type||"")||visited.has(account.name))continue;
   if(visited.size>=30){warnings.push("Limite de grupos consultados; a lista pode estar incompleta.");break;}
   visited.add(account.name);
   try{
    const nested=await paginated<Account>(base,"accounts",{pageSize:"20",parentAccount:account.name},25);
    for(const child of nested.items)if(accountPattern.test(child.name)&&!accounts.has(child.name))accounts.set(child.name,child);
    if(nested.truncated)warnings.push("Há mais contas no grupo "+(account.accountName||account.name)+".");
   }catch{warnings.push("Não foi possível consultar todas as contas do grupo "+(account.accountName||account.name)+".");}
  }
  const profiles=new Map<string,Location & {locationId:string; accountId:string; accountIds:string[]}>();
  const directory=Array.from(accounts.values()).filter(a=>a.type!=="USER_GROUP");
  const accountResults:{accountId:string; title:string; type:string; count:number; status:string}[]=[];
  // Limit parallel requests and expose any partial results rather than implying completeness.
  for(let start=0;start<directory.length;start+=5){
   await Promise.all(directory.slice(start,start+5).map(async account=>{
    const accountId=account.name.slice(9),title=account.accountName||account.name;
    let count=0,status="ok";
    try{
     const result=await paginated<Location>("https://mybusinessbusinessinformation.googleapis.com/v1/"+account.name+"/locations","locations",{pageSize:"100",readMask:"name,title,storeCode,categories,storefrontAddress",orderBy:"title"},20);
     for(const location of result.items){
      if(!location.name||!locationPattern.test(location.name))continue;
      const locationId=location.name.slice(10);count++;
      const existing=profiles.get(locationId);
      if(existing){if(!existing.accountIds.includes(accountId))existing.accountIds.push(accountId);}
      else profiles.set(locationId,{...location,locationId,accountId,accountIds:[accountId]});
     }
     if(result.truncated){status="partial";warnings.push("Há mais perfis na conta "+title+".");}
    }catch{status="error";warnings.push("Falha ao consultar perfis de "+title+".");}
    accountResults.push({accountId,title,type:account.type||"UNKNOWN",count,status});
   }));
  }
  return NextResponse.json({connected:true,count:profiles.size,accounts:accountResults.sort((a,b)=>a.title.localeCompare(b.title)),locations:Array.from(profiles.values()).sort((a,b)=>(a.title||"").localeCompare(b.title||"")),warnings,complete:warnings.length===0},{headers});
 }catch(error){
  const message=error instanceof Error?error.message:"Falha ao consultar Google.";
  return NextResponse.json({connected:false,error:message},{status:message.includes("não conectado")?401:502,headers});
 }
}
