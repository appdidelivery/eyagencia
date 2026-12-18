import test from 'node:test';
import assert from 'node:assert/strict';
import {queuedMessage} from '../app/lib/prospect-approved-message.ts';
import {prospectDraft,sameBusiness} from '../app/lib/prospect-agent-model.ts';
import {authorizedWindow,PILOT_PER_BRAND} from '../app/lib/prospect-outreach-policy.ts';
const site='https://loja.com.br/',email='contato@loja.com.br',now=new Date().toISOString();
function fixture(brand='EYAGENCIA'){
 const candidate={name:'Loja',site,brand,email,source:site,discovery:site};
 const audit={url:site,at:now,scores:{performance:30},findings:[{title:'Desempenho mobile',detail:'Pontuação de performance Lighthouse mobile: 30/100 nesta medição.',observedAt:now,url:site}]};
 return {...prospectDraft(candidate,audit,now,'id'),consentDate:'2026-01-01',consentAddress:email,consentEvidence:'Solicitou análise no formulário de contato',consentRecordedBy:'operator'};
}
const row=fixture();
test('EY automática com diagnóstico original, sem aprovação',()=>{
 assert.equal(row.status,'em revisão');
 const m=queuedMessage(row);assert.equal(m.email,email);assert.ok(row.notes.includes(m.subject+'\n\n'+m.body));assert.ok(!m.body.includes('FOLLOW-UP'));
});
test('recusa ausência, alteração, revogação e uso indevido de autorização',()=>{
 for(const patch of [{consentEvidence:''},{consentDate:'2099-01-01'},{consentAddress:'outro@loja.com.br'},{consentRecordedBy:'agent:prospect'},{createdBy:'operator'},{source:'https://outro.com.br'},{notes:row.notes.replace('Olá,','Compre,')},{status:'não contatar'},{status:'abordado'},{status:'descartado'}])assert.equal(queuedMessage({...row,...patch}),null);
});
test('VELO continua exigindo aprovação',()=>{
 const v=fixture('VELO');assert.equal(queuedMessage(v),null);assert.ok(queuedMessage({...v,status:'aprovado'}));
});
test('duplicidade, janela de Brasília e limite diário',()=>{
 assert.ok(sameBusiness([row],{name:'Outra',site,brand:'EYAGENCIA'},email));
 assert.equal(PILOT_PER_BRAND,1);
 assert.ok(authorizedWindow(new Date('2026-12-21T12:10:00Z')));
 assert.ok(!authorizedWindow(new Date('2026-12-21T12:30:00Z')));
 assert.ok(!authorizedWindow(new Date('2026-12-19T12:10:00Z')));
});
