"use client";
import {useState} from "react";
import type {Row} from "../lib/crm-model";
import {publicSite} from "../lib/prospecting";
export default function ProspectBrief({row}:{row:Row}){
 const [status,set]=useState("");
 if(row.company!=="EYAGENCIA"||row.kind!=="prospect"||!["em revisão","aprovado"].includes(row.status))return null;
 let host="";
 try{host=new URL(publicSite(row.url)).hostname}catch{return null}
 const url="https://www.eyagencia.com.br/diagnostico-gratuito?site="+encodeURIComponent(host);
 const part=(row.notes||"").split("\n\nMedição mobile:")[0];
 const m=part.match(/\n1\. (.+?) — (.+)\nSugestão: (.+)\nFonte: (https:\/\/[^\s]+) \| ([^\s]+)/);
 if(!m)return null;
 try{if(new URL(publicSite(m[4])).hostname.replace(/^www\./,"")!==host.replace(/^www\./,"")||!Number.isFinite(Date.parse(m[5])))return null}catch{return null}
 const text=["Olá, equipe da "+row.title+"!","Aqui é a equipe da EYAGENCIA. Ao testar "+host+" no celular em "+new Date(m[5]).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})+", encontramos um ponto que vale revisar.","🔎 "+m[1]+" — "+m[2],"Por onde começar? "+m[3],"Fonte da medição: "+m[4],"Para ver o diagnóstico atualizado e receber o relatório gratuito, acesse "+url,"Se preferirem encerrar o contato, basta nos avisar.","Equipe EYAGENCIA"].join("\n\n");
 return <details className="ey-integration-note"><summary style={{cursor:"pointer",fontWeight:700}}>Abordagem personalizada • {host}</summary>
 <p>Confira a data e o canal aceito pela empresa. A cópia não altera autorizações nem dispara e-mails.</p>
 <textarea readOnly rows={9} style={{width:"100%"}} value={text} aria-label="Abordagem personalizada"/>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(text);set("Texto copiado.")}catch{set("Selecione o texto acima para copiar.")}}}>Copiar abordagem</button>{" · "}<a target="_blank" rel="noopener noreferrer" href={url}>Abrir diagnóstico</a><p role="status">{status}</p></details>
}