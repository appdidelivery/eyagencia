"use client";
import {useState,useEffect,type FormEvent} from "react";
import {offer} from "../lib/diagnostico";
type Result={body:string;scores:Record<string,number|null>|null;sent:boolean;saved:boolean};
function event(name:string){const w=window as Window & {dataLayer?:object[]};(w.dataLayer??=[]).push({event:name})}
export default function Form(){
 const [step,set]=useState(0),[busy,wait]=useState(false),[error,fail]=useState(""),[result,show]=useState<Result|null>(null),[site,change]=useState(""),[email,address]=useState("");
 useEffect(()=>{const host=new URLSearchParams(location.search).get("site");if(host&&/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)&&host.length<150)change(host)},[]);
 function move(n:number){set(n);fail("");requestAnimationFrame(()=>document.getElementById("pedido")?.scrollIntoView({block:"start"}))}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const fields=new FormData(e.currentTarget);
  if(!step){
   const s=site.trim().replace(/^https:\/\//i,"").replace(/\/$/,"");
   if(!/^([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(s))return fail("Digite apenas o domínio, por exemplo loja.com.br.");
   change(s);event("diagnostico_inicio");move(1);return;
  }
  wait(true);fail("");
  try{
   const r=await fetch("/api/diagnostico",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...Object.fromEntries(fields),request:fields.has("request"),contact:fields.has("contact"),action:step===1?"code":"report"})});
   const data=await r.json();
   if(!r.ok){fail(data.error||"Não foi possível concluir. Tente novamente.");return}
   if(step===1){event("diagnostico_codigo");move(2)}
   else {show(data);event(data.scores?"diagnostico_concluido":"diagnostico_indisponivel");if(data.saved&&fields.has("contact"))event("diagnostico_contato");move(3)}
  }catch{fail("A conexão foi interrompida. Verifique seu e-mail antes de tentar novamente.")}
  finally{wait(false)}
 }
 return <form id="pedido" onSubmit={submit} className="edcard">
 <small>{step===3?"RESULTADO":"ETAPA "+(step+1)+" DE 3"}</small>
 <h2>{["Qual é o seu site?","Onde enviamos a análise?","Confirme seu e-mail",result?.scores?"Seu diagnóstico":"Medição indisponível"][step]}</h2>
 <div hidden={step!==0}><label>Site da empresa<input name="site" type="text" inputMode="url" autoCapitalize="none" value={site} required onChange={e=>change(e.target.value)} placeholder="sualoja.com.br" maxLength={150}/></label>
 <p>Vamos testar a página inicial em três áreas.</p><ul>{["Velocidade no celular","Visibilidade na busca","Acessibilidade"].map(t=><li key={t}>✓　{t}</li>)}</ul></div>
 {step>=1&&<div hidden={step!==1}><div className="edpair"><label>Nome<input name="name" autoComplete="name" minLength={2} required maxLength={70}/></label><label>Empresa<input name="company" autoComplete="organization" minLength={2} required maxLength={95}/></label></div>
 <label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={150} value={email} onChange={e=>address(e.target.value)}/></label>
 <label>WhatsApp (opcional)<input name="phone" type="tel" autoComplete="tel" placeholder="(48) 99999-9999" maxLength={25}/></label>
 <input hidden tabIndex={-1} autoComplete="off" name="website"/>
 <label className="edcheck"><input type="checkbox" name="request" required/>Solicito o diagnóstico de {site} e o envio do código e do relatório para meu e-mail.</label>
 <label className="edcheck"><input type="checkbox" name="contact"/>{offer} (Opcional)</label><a href="#duvidas">Uso dos dados</a></div>}
 {step===2&&<><p>Enviamos um código para <b>{email}</b>. Ele vale por 10 minutos. Confira também o spam.</p><label>Código de 6 dígitos<input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required maxLength={6}/></label></>}
 {error&&<p role="alert">{error}</p>}
 {step<3&&<><button className="edcta" disabled={busy}>{busy?(step===1?"Enviando código…":"Medindo o site. Aguarde até um minuto…"):["Começar diagnóstico →","Receber código →","Gerar meu relatório →"][step]}</button>
 {step===0?<div className="ednote">Sem custo • Sem cartão • Sem acesso ao painel</div>:<button type="button" disabled={busy} onClick={()=>move(step-1)}>{step===2?"Voltar e solicitar novo código":"Alterar site"}</button>}</>}
 {step===3&&result&&<div aria-live="polite">{result.scores&&<p>{result.sent?"Cópia enviada para "+email+".":"Envio não confirmado. Salve a análise abaixo."}</p>}
 <article>{result.body}</article>{!result.saved&&<p>Não foi possível registrar o pedido no CRM.</p>}
 <a className="edcta" target="_blank" rel="noopener noreferrer" href={"https://wa.me/554832200260?text="+encodeURIComponent("Olá, EYAGENCIA! Quero conversar sobre o diagnóstico de "+site+".")}>Conversar pelo WhatsApp ↗</a>
 <button type="button" onClick={()=>location.assign("/diagnostico-gratuito")}>Testar outro site</button></div>}
 </form>
}