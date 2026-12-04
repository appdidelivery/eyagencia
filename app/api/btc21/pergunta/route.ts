import nodemailer from "nodemailer";
import { makeBtc21Handler, makeBtc21Quota, type Question } from "../../../lib/btc21-question";
import { MAIL_ACCOUNTS, umblerConfig } from "../../../lib/umbler-config";

export const runtime = "nodejs";
export const maxDuration = 30;

async function deliver(message: Question) {
  const c=umblerConfig("contato",process.env);
  const to=MAIL_ACCOUNTS.contato;
  const modulo=message.modulo==="final"?"fim da jornada":"módulo "+message.modulo;
  const tx=nodemailer.createTransport({
    host:c.smtpHost,port:c.smtpPort,secure:false,requireTLS:true,
    auth:{user:c.user,pass:c.pass},tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},
    connectionTimeout:4000,greetingTimeout:4000,socketTimeout:5500,
    logger:false,debug:false,
  });
  try{
    const result=await tx.sendMail({
      from:{name:"BTC21",address:c.user},
      to,replyTo:{address:message.email},subject:"[BTC21] Pergunta | "+modulo,
      text:`Nova pergunta pelo formulário BTC21.\nOrigem: ${modulo}\n\nNome: ${message.nome||"Não informado"}\nE-mail para resposta: ${message.email}\n\n${message.pergunta}\n`,
      disableFileAccess:true,disableUrlAccess:true,
    });
    if(!Array.isArray(result.accepted)||!result.accepted.some((item:unknown)=>typeof item==="string"&&item.toLowerCase()===to)){
      throw new Error("not_accepted");
    }
  }finally{tx.close();}
}

const handler=makeBtc21Handler({
  production:()=>process.env.VERCEL_ENV==="production",
  consume:makeBtc21Quota(process.env),
  deliver,
});

export const OPTIONS=handler.OPTIONS;
export const POST=handler.POST;
