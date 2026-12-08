import {redirect} from 'next/navigation'
import {recentAssistedContent} from '@/app/api/social-agent/assistedContent'
import {getCrmUser} from '@/app/lib/crm-google-session'
import {diagnosticEvidence,pendingYoutubeChannels} from '@/app/lib/social-google-oauth'
import {brands,channels,bindingStatus,youtubeBrands,socialBrandLabels,isBrand} from '@/app/lib/social-google-binding'
export const metadata={title:'Conexões de marketing | EYAGENCIA',robots:{index:false,follow:false}}
export const dynamic='force-dynamic'
export const runtime='nodejs'
export default async function SocialConnections({searchParams}:{searchParams:Promise<{status?:string}>}){
 const user=await getCrmUser()
 if(!user)redirect('/admin')
 const status=(await searchParams).status
 const bindingEnabled=process.env.SOCIAL_GOOGLE_BINDINGS_ENABLED==='true'
 const evidence=status==='diagnostic_ok'?await diagnosticEvidence(user.sub):null
 const diagnosticMessage=evidence?{label:(evidence.brand==='eyagencia'?'EYAGENCIA':'Velo Delivery')+' — '+(evidence.channel==='gbp'?'Perfil da Empresa':'YouTube')}:null
 const queue=process.env.VERCEL_ENV==='production'?await recentAssistedContent().catch(()=>null):null
 const messages:Record<string,string>={youtube_select:'Canal autorizado. Selecione a marca correspondente e confirme o vínculo abaixo.',youtube_selection_expired:'A seleção expirou ou não pôde ser verificada. Adicione o canal novamente.',youtube_no_channels:'A autorização foi aceita, mas o YouTube não retornou nenhum canal associado. Verifique a conta de marca e o canal padrão no YouTube.',youtube_response_invalid:'O YouTube retornou dados de canal incompletos. Nenhum vínculo foi criado.',youtube_pagination_incomplete:'O YouTube não concluiu a listagem dos canais. Nenhum vínculo incerto foi criado.',youtube_target_conflict:'Este canal ou esta marca já tem outro vínculo. Nenhum vínculo foi substituído.',portfolio_connected:'Conexão salva. Confira as marcas vinculadas abaixo.',portfolio_partial:'Parte dos acessos foi vinculada. Os demais precisam de outro login ou de uma identificação válida.',portfolio_blocked:'Nenhum vínculo novo foi salvo. Confira as permissões e tente com o login administrador da marca.',no_matching_profiles:'Nenhum perfil com os domínios oficiais das marcas foi encontrado neste login.',account_pagination_incomplete:'A lista de contas do Google não foi concluída. Nenhum vínculo incerto foi criado.',location_pagination_incomplete:'A lista de perfis não foi concluída. Nenhum vínculo incerto foi criado.',invalid:'Solicitação inválida ou sessão expirada. Atualize a página e tente conectar novamente.',invalid_origin:'Origem da solicitação não autorizada. Abra o painel pelo domínio oficial.',disconnected:'Vínculo local removido; novos envios ficam bloqueados.',consent_required:'Confirme a autorização antes de continuar.',production_only:'Conexões reais disponíveis apenas em produção.',connected:'Autorização vinculada e gravada.',cancelled:'Autorização não concluída.',channel_identity_not_unique:'Não foi possível verificar a identidade do canal autorizado. Confira o canal ativo no YouTube.',location_identity_not_unique:'Não foi encontrado um único Perfil com o site oficial da marca.',existing_target_mismatch:'Já existe vínculo com outro destino. Nenhum vínculo foi substituído.',offline_access_missing:'Google não concedeu autorização offline.',provider_error:'Google recusou a autorização.',private_storage_missing:'Armazenamento privado indisponível.',connection_failed:'Não foi possível confirmar a autorização.',published:'Post confirmado LIVE pelo Google.',submitted:'Post enviado, aguardando confirmação do Google.',no_content:'Não há conteúdo de hoje elegível ou já foi enviado.',verification_required:'Envio incerto: confira no Google antes de tentar novamente.',account_not_connected:'Vincule o Perfil da Empresa antes de publicar.'}
 const live=process.env.VERCEL_ENV==='production'
 const rows=await Promise.all(youtubeBrands.map(async brand=>({brand,items:await Promise.all(channels.filter(channel=>channel==='youtube'||isBrand(brand)).map(async channel=>{
  try{return {channel,binding:live?await bindingStatus(brand,channel):null,unavailable:!live}}catch{return {channel,binding:null,unavailable:true}}
 }))})))
 const connected=rows.reduce((n,row)=>n+row.items.filter(item=>item.binding).length,0)
 const total=rows.reduce((n,row)=>n+row.items.length,0)
 const primary={background:'#e5f2ec',color:'#15362d',padding:'12px 20px',border:'1px solid #8ab5a1',borderRadius:10,fontWeight:700,cursor:'pointer'}
 const canConnect=live&&bindingEnabled
 const pending=status==='youtube_select'&&canConnect?await pendingYoutubeChannels(user.sub):null
 const availableBrands=rows.filter(row=>row.items.some(item=>item.channel==='youtube'&&!item.binding&&!item.unavailable)).map(row=>row.brand)
 const linkedChannels=new Set(rows.flatMap(row=>row.items.filter(item=>item.channel==='youtube'&&item.binding).map(item=>item.binding!.target)))
 const availableChannels=pending?.filter(item=>!linkedChannels.has(item.target))||[]
 return <main style={{maxWidth:920,margin:'36px auto',padding:'16px 24px',fontFamily:'system-ui'}}>
  <a href="/admin/social" style={{display:'inline-block',marginBottom:16}}>← Sophia</a>
  <p style={{fontSize:13,letterSpacing:1}}>SOPHIA · CONTAS E CANAIS</p>
  <h1 style={{fontSize:30,fontWeight:700,margin:'6px 0 12px'}}>Conectar Google e YouTube</h1>
  <p style={{fontSize:16,lineHeight:1.5}}>Uma autorização por login quando possível. A Sophia identifica os perfis pelos domínios oficiais. Para YouTube, confirme o canal e a marca. Conectar não publica conteúdo automaticamente.</p>
  <p style={{fontSize:16,fontWeight:700,margin:'20px 0'}}>{connected} de {total} vínculos salvos</p>
  {status&&<p role="status" style={{border:'1px solid #8888',borderRadius:10,padding:12,marginBottom:16}}>{diagnosticMessage?diagnosticMessage.label+': identidade confirmada.':status==='scope_missing'?'Permissões incompletas: permita o acesso solicitado pelo Google.':status==='binding_disabled'?'Conexão permanente ainda não habilitada.':messages[status]||'Não foi possível confirmar a autorização. Verifique os acessos.'}</p>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:14}}>
   <section style={{border:'1px solid #8885',borderRadius:14,padding:18}}>
    <h2 style={{fontSize:19,fontWeight:700}}>Perfis da Empresa</h2>
    <p style={{margin:'8px 0 16px'}}>EYAGENCIA e Velo Delivery. Reaproveita a sessão autorizada se ela for válida; caso contrário, abre o Google.</p>
    <form method="post" action="/api/admin/social/connect"><input type="hidden" name="channel" value="gbp"/><input type="hidden" name="consent" value="yes"/><button style={primary} disabled={!canConnect} name="action" value="portfolio">Conectar perfis Google</button></form>
    <details style={{marginTop:12}}><summary>Usar outra conta Google</summary><form method="post" action="/api/admin/social/connect" style={{marginTop:10}}><input type="hidden" name="channel" value="gbp"/><input type="hidden" name="consent" value="yes"/><button style={primary} disabled={!canConnect} name="action" value="portfolio_other">Escolher outro login</button></form></details>
   </section>
   <section style={{border:'1px solid #8885',borderRadius:14,padding:18}}>
    <h2 style={{fontSize:19,fontWeight:700}}>YouTube</h2>
    <p style={{margin:'8px 0 16px'}}>Autorize seu canal no Google. Na volta, confirme a marca correspondente, mesmo que o nome do canal seja diferente.</p>
    <form method="post" action="/api/admin/social/connect"><input type="hidden" name="channel" value="youtube"/><input type="hidden" name="consent" value="yes"/><button style={primary} disabled={!canConnect} name="action" value="portfolio">Adicionar canal YouTube</button></form>
    <p style={{fontSize:13,marginTop:12}}>Caso a conta tenha vários canais, <a href="https://www.youtube.com/account_advanced" target="_blank" rel="noreferrer">confira o canal padrão no YouTube</a> antes de autorizar. Não é preciso criar um novo canal.</p>
   </section>
  </div>
  {status==='youtube_select'&&<section style={{border:'1px solid #8ab5a1',borderRadius:14,padding:18,marginTop:16}}>
   <h2 style={{fontSize:20,fontWeight:700}}>Confirmar vínculo YouTube</h2>
   {!pending?<p>Não foi possível carregar os canais autorizados. Clique em Adicionar canal YouTube novamente.</p>:!availableChannels.length?<p>Não há novos canais disponíveis nesta autorização. Confira os vínculos existentes ou escolha outro canal no Google.</p>:!availableBrands.length?<p>Todas as marcas já têm canais vinculados.</p>:<form method="post" action="/api/admin/social/connect" style={{display:'grid',gap:12,marginTop:12}}>
    <input type="hidden" name="channel" value="youtube"/><input type="hidden" name="action" value="confirm_youtube"/>
    <label>Canal autorizado pelo Google<br/><select name="target" required defaultValue={availableChannels.length===1?availableChannels[0].target:''} style={{width:'100%',padding:10}}><option value="" disabled>Selecione o canal</option>{availableChannels.map(item=><option key={item.target} value={item.target}>{item.label} — {item.target}</option>)}</select></label>
    <div>{availableChannels.map(item=><p key={item.target} style={{fontSize:13}}><a href={'https://www.youtube.com/channel/'+item.target} target="_blank" rel="noreferrer">Conferir canal: {item.label}</a></p>)}</div>
    <label>Marca correspondente<br/><select name="brand" required defaultValue="" style={{width:'100%',padding:10}}><option value="" disabled>Selecione a marca</option>{availableBrands.map(brand=><option key={brand} value={brand}>{socialBrandLabels[brand]}</option>)}</select></label>
    <label><input type="checkbox" name="confirm" value="yes" required/> Confirmo que este canal pertence à marca selecionada.</label>
    <button style={primary} type="submit">Confirmar vínculo</button>
   </form>}
  </section>}
  <p style={{fontSize:13,margin:'14px 0 24px',lineHeight:1.5}}>Ao conectar, você autoriza a consulta dos destinos e o armazenamento criptografado das permissões para uso posterior da Sophia, conforme a <a href="https://www.velodelivery.com.br/privacidade" target="_blank" rel="noreferrer">política de privacidade</a>. Nenhuma postagem ou geração paga é iniciada.</p>
  {!canConnect&&<p role="status">Conexões permanentes indisponíveis neste ambiente.</p>}
  <section style={{border:'1px solid #8885',borderRadius:14,padding:18,margin:'20px 0'}}>
   <h2 style={{fontSize:20,fontWeight:700,marginBottom:10}}>Minhas marcas</h2>
   {rows.map(({brand,items})=><article key={brand} style={{borderTop:'1px solid #8884',padding:'12px 0'}}><h3 style={{fontWeight:700,marginBottom:5}}>{socialBrandLabels[brand]}</h3>{items.map(({channel,binding,unavailable})=><div key={channel} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:10,padding:'6px 0'}}><strong style={{minWidth:145}}>{channel==='gbp'?'Perfil da Empresa':'YouTube'}</strong><span style={{color:binding?'#6ec8a3':undefined}}>{unavailable?'Status indisponível':binding?'Vinculado: '+binding.label:'Não vinculado'}</span>{binding&&<details><summary>Gerenciar</summary><form method="post" action="/api/admin/social/connect"><input type="hidden" name="brand" value={brand}/><input type="hidden" name="channel" value={channel}/><input type="hidden" name="action" value="disconnect"/><label><input type="checkbox" name="confirm" value="yes" required/> Remover este vínculo local</label> <button type="submit">Desconectar</button></form></details>}</div>)}</article>)}
  </section>
  <details style={{border:'1px solid #8885',borderRadius:12,padding:20,margin:'20px 0'}}>
  <summary style={{fontWeight:700}}>Conteúdos para publicação assistida</summary>
  <p>Últimos sete dias de conteúdo com publicação Meta registrada. Use as imagens individuais e a legenda para publicar no TikTok e YouTube Studio. Google: após vincular a marca, use a publicação de hoje.</p>
  {!queue?<p>Fila indisponível neste ambiente.</p>:queue.map(({brand,items})=><div key={brand}><h3>{brand==='eyagencia'?'EYAGENCIA':'Velo Delivery'}</h3><form method="post" action="/api/admin/social/google-publish"><input type="hidden" name="brand" value={brand}/><label><input type="checkbox" name="confirm" value="yes" required/> Autorizo enviar uma publicação de hoje ao Perfil da Empresa vinculado, sem duplicar.</label> <button type="submit">Publicar no Google agora</button></form>
  {!items.length?<p>Nenhum conteúdo elegível.</p>:items.map(item=><article key={item._id} style={{borderTop:'1px solid #8885',padding:'16px 0'}}>
  <strong>{item.title}</strong><p style={{whiteSpace:'pre-wrap'}}>{item.caption}</p>
  {item.video?<p><a href={item.video} target="_blank" rel="noreferrer">Abrir MP4 original</a></p>:<div style={{display:'flex',gap:12,flexWrap:'wrap'}}>{item.images?.map((url,i)=><a key={i} href={url} target="_blank" rel="noreferrer">Imagem {i+1}</a>)}</div>}
  <p><a href="https://studio.youtube.com/" target="_blank" rel="noreferrer">YouTube Studio — {item.video?'vídeo/Short':'Posts'}</a> · <a href="https://www.tiktok.com/upload" target="_blank" rel="noreferrer">TikTok — publicar</a></p>
  </article>)}</div>)}
  </details>
  <p>A revogação completa pode ser realizada nas <a href="https://security.google.com/settings/security/permissions" target="_blank" rel="noreferrer">permissões da Conta Google</a>; como o aplicativo é compartilhado, isso pode afetar outras integrações. Para excluir dados, contate contato@eyagencia.com.br.</p><p>YouTube Posts: acesso à API piloto ainda não homologado. TikTok: depende de integração homologada.</p>
 </main>
}
