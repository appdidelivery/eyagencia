// Read-only diagnostics. No messages, identifiers, addresses or credentials in logs.
import {umblerConfig,safeMailFailure} from '../app/lib/umbler-config.ts';
import {readSnapshot} from '../app/lib/crm-blob.ts';
import {queuedMessage} from '../app/lib/prospect-approved-message.ts';
import {hasEmailConsent} from '../app/lib/prospect-consent.ts';
import nodemailer from 'nodemailer';
import {ImapFlow} from 'imapflow';
const env=process.env;
try{
 const token=env.BLOB_READ_WRITE_TOKEN;
 const snapshot=await readSnapshot('ey-crm/records-v1.json',{token,storeId:token.split('_')[3]});
 const pending=snapshot.rows.filter(r=>r.company==='EYAGENCIA'&&r.kind==='prospect'&&r.createdBy==='agent:prospect'&&['em revisão','aprovado'].includes(r.status));
 console.info('EY-SDR queue',JSON.stringify({active:env.EY_PROSPECT_AGENT_DISABLED!=='1'&&env.EY_PROSPECT_SEND_DISABLED!=='1',pending:pending.length,withConsent:pending.filter(r=>hasEmailConsent(r)).length,standardOrApproved:pending.filter(r=>queuedMessage(r)).length,recent:pending.filter(r=>Date.now()-Date.parse(r.createdAt)<7*86400000).length}));
}catch{console.info('EY-SDR queue unavailable')}
try{
 const c=umblerConfig('contato',env);
 const opts={auth:{user:c.user,pass:c.pass},logger:false,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000,tls:{rejectUnauthorized:true,minVersion:'TLSv1.2'}};
 const smtp=nodemailer.createTransport({...opts,host:c.smtpHost,port:c.smtpPort,secure:false,requireTLS:true});
 try{await smtp.verify();console.info('EY-SDR SMTP OK')}catch(e){console.info('EY-SDR SMTP',safeMailFailure(e))}finally{smtp.close()}
 const imap=new ImapFlow({...opts,host:c.imapHost,port:c.imapPort,secure:true,disableAutoIdle:true});
 imap.on('error',()=>{});
 const timer=setTimeout(()=>imap.close(),16000);
 try{await imap.connect();await imap.mailboxOpen('INBOX',{readOnly:true});console.info('EY-SDR IMAP OK')}catch(e){console.info('EY-SDR IMAP',safeMailFailure(e))}finally{clearTimeout(timer);imap.close()}
}catch{console.info('EY-SDR config unavailable')}
