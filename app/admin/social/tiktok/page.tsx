import {redirect} from 'next/navigation'
import {getCrmUser} from '@/app/lib/crm-google-session'
import {tiktokSandboxConfigured,tiktokSandboxEvidence,TIKTOK_REDIRECT_URI} from '@/app/lib/sophia-tiktok-sandbox'
export const metadata={title:'Sophia Social AI | TikTok Sandbox',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export const runtime='nodejs'
export default async function TikTokSandbox({searchParams}:{searchParams:Promise<{status?:string}>}){
 const user=await getCrmUser()
 if(!user)redirect('/admin')
 const configured=tiktokSandboxConfigured(),proof=await tiktokSandboxEvidence(user.sub),status=(await searchParams).status
 const messages:Record<string,string>={not_configured:'Credenciais Sandbox indisponíveis neste ambiente.',invalid:'Sessão de autorização inválida ou expirada.',consent_required:'Confirme o consentimento para continuar.',cancelled:'Autorização cancelada.',provider_error:'TikTok não aceitou a troca do código. Confira a configuração Sandbox.',scope_missing:'Permissão de leitura básica não confirmada.',profile_error:'Não foi possível confirmar o perfil.',connection_failed:'Teste não concluído.'}
 return <main style={{maxWidth:760,margin:'48px auto',padding:24,fontFamily:'system-ui'}}>
  <a href="/admin">Voltar ao painel</a>
  <h1>Sophia Social AI — TikTok</h1><p>Homologação de autenticação em Sandbox. Conta de teste esperada: @eyagenciamkt.</p>
  <section style={{border:'1px solid #8885',borderRadius:12,padding:20}}>
   <h2>Testar identidade da conta</h2>
   <p>{configured?'Credenciais de teste configuradas.':'Teste disponível apenas no domínio de produção com credenciais Sandbox.'}</p>
   <p>Callback: <code>{TIKTOK_REDIRECT_URI}</code></p>
   {proof?<p role="status">Identidade retornada pelo TikTok: <strong>{proof.label}</strong> (ID final {proof.openIdSuffix}). Confira se corresponde à conta piloto. Nenhum token foi armazenado.</p>:status?<p role="status">{messages[status]||'Não há evidência de autorização válida nesta sessão.'}</p>:null}
   <form method="post" action="/api/auth/tiktok/connect">
    <label><input type="checkbox" name="consent" value="yes" required/> Li os <a href="/sophia/termos" target="_blank" rel="noreferrer">termos do piloto</a> e a <a href="/sophia/privacidade" target="_blank" rel="noreferrer">política de privacidade</a> e autorizo a leitura temporária do meu nome de exibição e identificador TikTok para verificar esta integração. Não autorizo publicação.</label>
    <p><button type="submit" disabled={!configured}>Testar autorização TikTok</button></p>
   </form>
  </section>
  <p>Este piloto não armazena tokens, não vincula contas permanentemente, não publica e não ativa tarefas automáticas. A evidência temporária de identidade expira em dez minutos. Você pode revogar o acesso nas configurações da sua conta TikTok.</p>
 </main>
}
