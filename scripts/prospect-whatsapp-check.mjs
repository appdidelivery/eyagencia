// Read-only preflight. Only aggregate counts, no phone numbers or prospect data in logs.
import {readSnapshot} from "../app/lib/crm-blob.ts";
import {findProspectWhatsApp} from "../app/lib/prospect-agent-network.ts";
import {whatsappNumber,waDraft} from "../app/lib/prospect-whatsapp.ts";
const token=process.env.BLOB_READ_WRITE_TOKEN;
const db=await readSnapshot("ey-crm/records-v1.json",{token,storeId:token.split("_")[3]});
const rows=db.rows.filter(r=>r.createdBy==="agent:prospect"&&waDraft(r)).slice(0,10);
let stored=0,unique=0,multiple=0,missing=0;
await Promise.all(rows.map(async r=>{
 if(whatsappNumber(r.phone)){stored++;return}
 const options=await findProspectWhatsApp(r.url,r.title,r.source||"").catch(()=>[]);
 if(options.length===1)unique++;else if(options.length>1)multiple++;else missing++;
}));
console.log("EY-WA",JSON.stringify({total:rows.length,stored,unique,multiple,missing}));
