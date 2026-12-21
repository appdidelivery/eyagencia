// Editorial próprio e arte determinística para clientes da Sophia.
// As marcas usam seus arquivos oficiais public/logo-*.webp, sem redesenhar logotipos.
export const CLIENT_BRANDS = Object.freeze({
  'mamedes-papeis': {
    name:'Mamedes Papéis', short:'MAMEDES PAPÉIS',
    logo:'logo-mamedes-papeis.webp',
    dark:'#122F43', mid:'#1C536B', accent:'#F1C977',
    hashtag:'#MamedesPapeis #Embalagens #GestaoDeNegocios',
    motivation:{
      title:'Uma boa semana começa nos detalhes.',
      subtitle:'Organização e cuidado fazem parte de cada entrega.',
      items:[
        'Comece a semana conferindo as prioridades da operação.',
        'Uma embalagem escolhida com atenção valoriza a apresentação.',
        'Medidas e quantidades claras reduzem dúvidas na separação.',
        'Organize os papéis por uso para facilitar a rotina.',
        'Escute quem prepara e recebe cada pedido.',
        'A consistência aparece nas pequenas decisões diárias.',
      ],
    },
    curiosity:{
      title:'Você conhece a função de cada papel?',
      subtitle:'Seis observações úteis para quem trabalha com embalagens.',
      items:[
        'Papel kraft é conhecido pela aparência natural e usos em embalagens.',
        'Papel manteiga e papel parafinado não são a mesma coisa.',
        'A aplicação do papel deve orientar a escolha da gramatura.',
        'Medidas compatíveis com o produto evitam excesso de material.',
        'Na rotina do delivery, a apresentação da embalagem importa.',
        'Antes de usar papel com alimentos, confira a indicação do fabricante.',
      ],
    },
  },
  'soller-embalagens': {
    name:'Soller Embalagens', short:'SOLLER EMBALAGENS',
    logo:'logo-soller-embalagens.webp',
    dark:'#183B42', mid:'#246873', accent:'#F4C57F',
    hashtag:'#SollerEmbalagens #Embalagens #Empreendedorismo',
    motivation:{
      title:'Comece a semana com tudo organizado.',
      subtitle:'Planejamento, equipe e atenção ao cliente fazem diferença.',
      items:[
        'Separe as prioridades antes de começar os pedidos.',
        'Uma equipe alinhada entende melhor cada etapa do trabalho.',
        'Confira tamanhos e necessidades antes de escolher a embalagem.',
        'Cuidar da apresentação também é cuidar da experiência.',
        'Organização de estoque ajuda a manter a operação fluindo.',
        'Reconheça quem faz a rotina acontecer todos os dias.',
      ],
    },
    curiosity:{
      title:'Embalagem também comunica.',
      subtitle:'Seis detalhes que merecem atenção em cada negócio.',
      items:[
        'Tamanho e formato mudam a experiência de transportar produtos.',
        'O material precisa ser escolhido conforme o uso pretendido.',
        'Proteção, apresentação e praticidade são necessidades distintas.',
        'A organização do estoque começa por categorias claras.',
        'Nem toda embalagem é indicada para contato direto com alimentos.',
        'Conferir especificações evita escolhas inadequadas para o produto.',
      ],
    },
  },
})

export function clientEditorial(slug, day) {
  const brand=CLIENT_BRANDS[slug]
  if(!brand||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('client_brand_or_day_invalid')
  // O índice avança exatamente uma unidade a cada segunda-feira.
  const week=Math.floor(Date.parse(day+'T12:00:00Z')/604800000)
  const kind=(week%2===0)?'motivation':'curiosity'
  const plan=brand[kind]
  const slides=[
    {headline:plan.title,detail:plan.subtitle},
    ...plan.items.map((message,i)=>({headline:message,detail:'IDEIA '+(i+1)+' DE 6'})),
    {headline:'Salve e compartilhe com sua equipe.',detail:'Veja mais conteúdos e soluções no perfil da '+brand.name+'.'},
  ]
  return {
    name:brand.name,kind,topic:plan.title,slides,
    caption:[
      kind==='motivation'?'☀️ Segunda-feira para começar com propósito.':'📦 Curiosidades do mundo das embalagens.',
      '',plan.title,'',...plan.items.map((tip,i)=>(i+1)+'. '+tip),
      '','Qual detalhe você já coloca em prática? Conte nos comentários.',
      'Salve este carrossel e compartilhe com sua equipe.','',brand.hashtag,
    ].join('\n'),
  }
}

function xml(value) {
  return String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
}
function wrapText(value,maxLength,maxLines){
  const words=String(value||'').split(/\s+/).filter(Boolean)
  const lines=[];let line=''
  for(const word of words){
    if(line && (line+' '+word).length>maxLength){lines.push(line);line=word}
    else line=line?line+' '+word:word
  }
  if(line)lines.push(line)
  if(lines.length>maxLines)throw Error('client_slide_text_overflow')
  return lines
}

export function makeClientBrandSlideSvg({slug,day,kind,slide,headline,detail}){
  const brand=CLIENT_BRANDS[slug]
  if(!brand||!Number.isInteger(slide)||slide<1||slide>8)throw Error('client_slide_invalid')
  const lines=wrapText(headline,slide===1?23:25,4)
  const secondary=wrapText(detail,40,3)
  const cover=slide===1
  const inner=slide!==1 && slide!==8
  const font=lines.length>=4?58:lines.length>=3?67:75
  const leading=font+24
  const start=lines.length>=4?360:lines.length>=3?400:450
  const heading=lines.map((line,i)=>'<text x="91" y="'+(start+i*leading)+'" font-size="'+font+'" font-weight="700" font-family="Noto Sans" fill="#FFFFFF">'+xml(line)+'</text>').join('')
  const subtitle=secondary.map((line,i)=>'<text x="92" y="'+(744+i*48)+'" font-size="34" font-family="Noto Sans" fill="#E7F4F7">'+xml(line)+'</text>').join('')
  const brandHeader=cover||slide===8?
    '<rect x="78" y="50" width="482" height="155" rx="24" fill="#FFFFFF"/>'+
    '<text x="605" y="145" font-size="27" font-family="Noto Sans" font-weight="700" fill="#E7F4F7">SOPHIA · EDITORIAL</text>':
    '<text x="92" y="137" font-size="43" font-family="Noto Sans" font-weight="700" fill="#FFFFFF">'+xml(brand.short)+'</text>'
  const label=kind==='motivation'?'SEGUNDA · MOTIVAÇÃO':'SEGUNDA · CURIOSIDADES'
  const cta=slide===8?'COMPARTILHE COM A EQUIPE':'DESLIZE PARA CONTINUAR'
  const number=String(slide).padStart(2,'0')+' / 08'
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">'+
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">'+
    '<stop stop-color="'+brand.dark+'"/><stop offset="1" stop-color="'+brand.mid+'"/></linearGradient></defs>'+
    '<rect width="1080" height="1080" fill="url(#bg)"/>'+
    '<circle cx="990" cy="560" r="245" fill="none" stroke="'+brand.accent+'" stroke-width="17" opacity=".25"/>'+
    '<circle cx="1000" cy="560" r="340" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".12"/>'+
    '<path d="M675 430 L1068 845" stroke="'+brand.accent+'" stroke-width="6" opacity=".35"/>'+
    '<rect x="0" y="0" width="12" height="1080" fill="'+brand.accent+'"/>'+
    brandHeader+
    '<rect x="91" y="248" width="510" height="58" rx="16" fill="'+brand.accent+'"/>'+
    '<text x="115" y="287" font-family="Noto Sans" font-size="27" font-weight="700" fill="'+brand.dark+'">'+label+'</text>'+
    heading+subtitle+
    '<rect x="90" y="920" width="664" height="69" rx="17" fill="'+brand.accent+'"/>'+
    '<text x="116" y="965" font-family="Noto Sans" font-size="29" font-weight="700" fill="'+brand.dark+'">'+cta+'</text>'+
    '<text x="972" y="968" text-anchor="end" font-family="Noto Sans" font-size="30" font-weight="700" fill="#FFFFFF">'+number+'</text>'+
    '</svg>'
}
