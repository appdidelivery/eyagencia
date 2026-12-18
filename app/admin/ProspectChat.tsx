"use client";
import {useRef,useState} from "react";
import {waDraft,waLink,whatsappNumber} from "../lib/prospect-whatsapp";
import {todayBR,nextProspectReturnDate,type Item,type Row} from "../lib/crm-model";
import "./prospect-chat.css";
type Choice={phone:string;source:string};
type Props={row:Row;rows:Row[];busy:boolean;save:(item:Item,id:string|null)=>Promise<boolean>};
export default function ProspectChat({row,rows,busy,save}:Props){
 const ref=useRef<HTMLDialogElement>(null);
 const [phone,setPhone]=useState(row.phone||""),[message,setMessage]=useState(""),[opened,mark]=useState(false),[loading,wait]=useState(false),[options,choices]=useState<Choice[]>([]),[note,status]=useState(""),[mobile,setMobile]=useState(false);
 const draft=waDraft(row);
 if(!draft)return null;
 const num=whatsappNumber(phone);
 const blocked=rows.some(x=>x.id!==row.id&&x.status==="não contatar"&&((num&&whatsappNumber(x.phone)===num)||(row.email&&row.email.toLowerCase()===x.email?.toLowerCase())||(row.url&&row.url===x.url)));
 const link=blocked?"":waLink(phone,message,mobile);
 function change(s:string){setPhone(s);mark(false)}
 async function start(){
  ref.current?.showModal();setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));setMessage(draft);status("");choices([]);mark(false);
  const stored=whatsappNumber(row.phone);
  setPhone(stored||"");if(stored){if(row.notes.includes("Telefone comercial. Confirmar WhatsApp"))status("Telefone comercial da fonte pública. Confirme se recebe WhatsApp antes de enviar.");return;}
  wait(true);
  try{
   const r=await fetch("/api/admin/crm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"find-whatsapp",id:row.id}),cache:"no-store"});
   const data=await r.json();if(!r.ok)throw Error(data.error||"Falha ao consultar o site.");
   const list:Choice[]=data.phones;
   choices(list);
   if(list.length===1)change(list[0].phone);
   if(!list.length)status("Nenhum link de WhatsApp confirmado. Informe o número comercial com DDD.");
  }catch{status("Consulta indisponível. Confira o site ou informe o WhatsApp manualmente.")}
  finally{wait(false)}
 }
 async function record(sent:boolean){
  if(!num||blocked||busy||(sent&&!opened))return;
  const item={...row,phone:num};
  if(sent){item.status="abordado";item.date=todayBR();item.followUpDate=nextProspectReturnDate(new Date());item.nextAction="WhatsApp enviado manualmente em "+item.date+". Verificar resposta antes de novo contato."}
  if(await save(item,row.id))ref.current?.close();else status("Não foi possível salvar. Atualize o CRM e confira o cadastro.");
 }
 return <><button type="button" className="ey-wa-open" onClick={start} disabled={busy||loading}>Contatar por WhatsApp</button>
 <dialog ref={ref} className="ey-wa-window" aria-label={"WhatsApp • "+row.title}>
 <div className="ey-wa-inner">
 <div className="ey-wa-head"><strong>{row.title}</strong><button type="button" aria-label="Fechar" onClick={()=>ref.current?.close()}>×</button></div>
 <p>{loading?"Procurando o WhatsApp no site oficial…":"Confira o número e a mensagem. Você decide se envia no WhatsApp."}</p>
 {options.map(o=><div key={o.phone}><button type="button" className="ey-link" onClick={()=>change(o.phone)}>Usar +{o.phone}</button>{" · "}<a className="ey-link" href={o.source} target="_blank" rel="noopener noreferrer">Ver fonte ↗</a></div>)}
 <label>WhatsApp com DDD<input type="tel" autoComplete="off" maxLength={30} disabled={loading||busy} value={phone} placeholder="(48) 9XXXX-XXXX" onChange={e=>change(e.target.value)}/></label>
 {phone&&!num&&<p role="alert">Confira o DDD e o número brasileiro.</p>}
 {blocked&&<p role="alert">Contato bloqueado por oposição registrada.</p>}
 <p role="status">{note}</p>
 <label>Mensagem personalizada<textarea rows={9} maxLength={1200} value={message} onChange={e=>{setMessage(e.target.value);mark(false)}}/></label>
 <small>Use apenas para contatos que aceitam essa abordagem. Abrir a conversa não registra envio.</small>
 {link&&!loading&&!busy?<a className="ey-wa-open" href={link} target="_blank" rel="noopener noreferrer" onClick={()=>mark(true)}>{mobile?"Abrir WhatsApp":"Abrir WhatsApp Web"} ↗</a>:<button className="ey-wa-open" disabled>Abrir WhatsApp</button>}
 {opened&&<button type="button" className="ey-secondary" disabled={busy} onClick={()=>record(true)}>Já enviei • registrar e agendar retorno</button>}
 {num&&num!==whatsappNumber(row.phone)&&!blocked&&<button type="button" className="ey-link" disabled={busy} onClick={()=>record(false)}>Salvar só o número</button>}
 <button type="button" className="ey-link" onClick={async()=>{try{await navigator.clipboard.writeText(message);status("Mensagem copiada.")}catch{status("Selecione a mensagem para copiar.")}}}>Copiar mensagem</button>
 </div></dialog></>
}