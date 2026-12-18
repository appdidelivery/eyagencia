"use client";
import {useRef,useState} from "react";
import {type Row,type Item,todayBR} from "../lib/crm-model";
import {buildApproach,type Audit} from "../lib/prospecting";
import {stages,stage,segments,leadItem,moveLead,duplicate,type Hit} from "../lib/lead-board";
import ProspectChat from "./ProspectChat";
import "./lead-board.css";
type Props={rows:Row[];busy:boolean;save:(item:Item,id:string|null)=>Promise<boolean>;edit:(r:Row)=>void;add:()=>void;bulk:(items:Item[])=>Promise<boolean>;calendar:(r:Row)=>React.ReactNode};
const states="AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
export default function LeadBoard({rows,busy,save,edit,bulk,add,calendar}:Props){
 const [city,setCity]=useState("Florianópolis"),[uf,setUF]=useState("SC"),[seg,setSeg]=useState(Object.keys(segments)[0]);
 const [hits,results]=useState<Hit[]>([]),[picked,pick]=useState<string[]>([]),[msg,tell]=useState(""),[running,run]=useState(""),[query,search]=useState(""),[filter,select]=useState("todos"),[alert,notify]=useState("");
 const [dates,schedule]=useState<Record<string,string>>({});
 const track=useRef<HTMLDivElement>(null);
 const pool=rows.filter(r=>r.kind==="prospect"&&r.company==="EYAGENCIA");
 const total=pool.filter(r=>!["não contatar","descartado"].includes(r.status));
 const due=(r:Row)=>!!r.followUpDate&&r.followUpDate<=todayBR()&&!["convertido","descartado","não contatar"].includes(r.status);
 const visible=pool.filter(r=>(filter==="todos"||filter==="fone"&&r.phone||filter==="sem"&&!r.url||filter==="retorno"&&due(r)||filter==="alta"&&r.priority==="alta")&&[r.title,r.unit,r.email,r.phone,r.service,r.url].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const matches=hits.filter(h=>!duplicate(rows,h));
 const locked=busy||!!running;
 function jump(i:number){const t=track.current,c=t?.children[i] as HTMLElement;if(t&&c)t.scrollTo({left:c.offsetLeft,behavior:"smooth"})}
 async function find(){
  results([]);pick([]);tell("");run("buscar");
  try{
   const r=await fetch("/api/admin/crm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"search-businesses",segment:seg,city,uf})}),a=await r.json();
   if(!r.ok)throw Error(a.error);
   results(a.hits);tell((a.hits.length?a.hits.length+" oportunidades para revisar.":"Sem novos resultados com site ou telefone. Confira a grafia do município ou altere o segmento.")+" "+a.skipped+" repetidas ou já cadastradas.");
  }catch(e){tell(e instanceof Error?e.message:"Não foi possível buscar.")}finally{run("")}
 }
 async function capture(){
  const items=matches.filter(h=>picked.includes(h.source)).map(leadItem);
  if(!items.length)return;
  if(await bulk(items)){pick([]);tell(items.length+" empresa(s) adicionada(s) aos captados.");select("todos");search("");jump(0)}
  else tell("Confira o aviso do CRM antes de tentar novamente.");
 }
 async function advance(r:Row,i:number){
  if(i===1&&!window.confirm("Confirma que já fez contato com "+r.title+"? Isso registra a abordagem e agenda o retorno. Nenhuma mensagem será enviada."))return;
  if(i===6&&!window.confirm("Mover "+r.title+" para descartados?"))return;
  try{
   const row=moveLead(r,stages[i][0]);
   if(await save(row,r.id)){notify(r.title+" → "+stages[i][1]);jump(i)}
   else notify("Etapa não confirmada. Confira o aviso do CRM.")
  }catch(e){notify((e as Error).message)}
 }
 async function audit(r:Row){
  run(r.id);notify("Medindo "+r.title+" no celular…");
  try{
   const response=await fetch("/api/admin/prospect-audit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:r.url})});
   const a=await response.json();if(!response.ok)throw Error(a.error);
   const report:Audit=a;
   if(!report.findings.length){notify("Sem falhas nos critérios avaliados em "+r.title+".");return}
   const d=buildApproach("EYAGENCIA",r.title,report.findings.slice(0,3));
   const notes=d.report+"\n\nMedição mobile: "+JSON.stringify(report.scores)+"\n\n"+r.notes;
   if(notes.length>5000)throw Error("Revise as observações antes de incluir o relatório.");
   notify(await save({...r,notes,priority:d.priority,nextAction:"Revisar diagnóstico e preparar contato."},r.id)?"Diagnóstico salvo para "+r.title:"Confira o aviso do CRM.");
  }catch(e){notify((e as Error).message)}finally{run("")}
 }
 return <div className="ey-board">
 <section className="ey-panel"><div className="lb-head"><div><small>EYAGENCIA</small><h2>Prospecção ativa</h2></div><button className="ey-secondary" disabled={locked} onClick={add}>+ Novo lead</button></div>
 <form className="lb-search" onSubmit={e=>{e.preventDefault();if(!locked)void find()}}>
 <label>Segmento<select className="ey-input" value={seg} onChange={e=>setSeg(e.target.value)}>{Object.keys(segments).map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Cidade<input required className="ey-input" value={city} maxLength={55} onChange={e=>setCity(e.target.value)}/></label>
 <label>UF<select className="ey-input" value={uf} onChange={e=>setUF(e.target.value)}>{states.map(x=><option key={x}>{x}</option>)}</select></label>
 <button className="ey-primary" disabled={locked}>{running==="buscar"?"Buscando…":"Prospectar"}</button></form>
 <p className="ey-muted">Dados de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> • Selecione até 10 empresas por vez. A busca não envia mensagens.</p>
 <p role="status">{msg}</p>
 {!!matches.length&&<><div className="lb-results">{matches.map(h=><label key={h.source}><input type="checkbox" checked={picked.includes(h.source)} disabled={locked||(!picked.includes(h.source)&&picked.length>=10)} onChange={e=>pick(e.target.checked?[...picked,h.source]:picked.filter(x=>x!==h.source))}/><span><b>{h.title}</b> · {h.where}<small>{h.service} · {h.phone||"Sem telefone"} · {h.url||"Sem site informado"}</small></span></label>)}</div>
 <div className="lb-head"><button className="ey-link" onClick={()=>pick(picked.length?[]:matches.slice(0,10).map(h=>h.source))}>{picked.length?"Limpar seleção":"Selecionar até 10"}</button><button className="ey-primary" disabled={locked||!picked.length} onClick={capture}>Adicionar ao funil ({picked.length})</button></div></>}
 </section>
 <section className="ey-panel"><div className="lb-stats">{[["Em aberto",total.filter(r=>r.status!=="convertido").length],["Com telefone",total.filter(r=>r.phone).length],["Retornos devidos",pool.filter(due).length],["Fechados",total.filter(r=>r.status==="convertido").length]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
 <div className="lb-filters"><input className="ey-input" placeholder="Buscar empresa, telefone, segmento…" aria-label="Buscar no funil" value={query} onChange={e=>search(e.target.value)}/><select className="ey-input" value={filter} aria-label="Filtrar leads" onChange={e=>select(e.target.value)}><option value="todos">Todos os leads</option><option value="fone">Com telefone</option><option value="sem">Sem site informado</option><option value="retorno">Retorno pendente</option><option value="alta">Prioridade alta</option></select></div>
 <div className="lb-nav">{stages.map(([id,title],i)=><button key={id} onClick={()=>jump(i)}>{title} · {visible.filter(r=>stage(r.status)===id).length}</button>)}</div>
 <p role="status">{alert}</p>
 <div className="lb-track" ref={track} aria-label="Funil de prospecção">{stages.map(([id,title],i)=>{
  const cards=visible.filter(r=>stage(r.status)===id).sort((a,b)=>Number(due(b))-Number(due(a))||(b.updatedAt||"").localeCompare(a.updatedAt||""));
  return <section key={id} className={"lb-lane lane"+i}><h3>{title} <span>{cards.length}</span></h3>
  {!cards.length&&<p className="ey-muted">Sem leads nesta etapa</p>}
  {cards.map(r=><article key={r.id}><strong>{r.title}</strong>
  <small>{[r.service,r.unit].filter(Boolean).join(" • ")}</small>
  {r.phone&&<p>{r.phone}</p>}{r.email&&<small>{r.email}</small>}
  {r.url&&<a href={r.url} target="_blank" rel="noopener noreferrer" className="ey-link">Site oficial ↗</a>}
  {r.status==="aprovado"&&<small>E-mail aprovado</small>}
  {i<5&&<p>{r.notes.match(/\n1\. (.+?) — /)?.[1]||r.nextAction}</p>}
  {i===0&&r.url&&!r.notes.includes("DIAGNÓSTICO GRATUITO")&&r.createdBy!=="agent:prospect"&&<button className="ey-secondary" disabled={locked} onClick={()=>audit(r)}>{running===r.id?"Analisando…":"Gerar diagnóstico"}</button>}
  {i===0&&<ProspectChat row={r} rows={rows} save={save} busy={locked}/>}
  {i>0&&i<5&&<details><summary className={due(r)?"lb-due":""}>{r.followUpDate?"Retorno • "+r.followUpDate.split("-").reverse().join("/"):"Agendar retorno"}</summary><input type="date" className="ey-input" aria-label="Data de retorno" value={dates[r.id]??r.followUpDate??""} onChange={e=>schedule({...dates,[r.id]:e.target.value})}/><button className="ey-link" disabled={locked||!dates[r.id]} onClick={()=>save({...r,followUpDate:dates[r.id]},r.id)}>Salvar retorno</button>{calendar(r)}</details>}
  {i<5&&<button disabled={locked} className="lb-next" onClick={()=>advance(r,i+1)}>{["Já contatei","Respondeu","Marcar em reunião","Proposta enviada","Fechar negócio"][i]} →</button>}
  <div className="lb-actions">{i>0&&i<7&&<button disabled={locked} onClick={()=>advance(r,i===6?0:i-1)}>{i===6?"Recuperar":"← Voltar"}</button>}<button disabled={locked} onClick={()=>edit(r)}>Editar</button>{i<5&&<button disabled={locked} onClick={()=>advance(r,6)}>Descartar</button>}</div>
  </article>)}</section>
 })}</div></section></div>
}