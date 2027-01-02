export const ORIGIN='https://shahinictcare.com';
export const PUBLIC_PATHS=['/','/courses','/free-classes','/books','/daily','/admission','/apply','/online-apply','/quiz','/talent-hunt'];
const xml=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
export function sitemap(data){
 const urls=PUBLIC_PATHS.map(p=>ORIGIN+p);
 for(const c of data.courses||[])if(c.active!==false)urls.push(ORIGIN+'/module?c='+encodeURIComponent(c.id));
 for(const c of data.onlineCourses||[])if(c.active!==false)urls.push(ORIGIN+'/course?id='+encodeURIComponent(c.id));
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...new Set(urls)].map(u=>'<url><loc>'+xml(u)+'</loc></url>').join('\n')+'\n</urlset>';
}
export function canonical(url){
 const u=new URL(url);let p=u.pathname;const aliases={'/index.html':'/','/learn.html':'/courses','/talent.html':'/talent-hunt'};
 p=aliases[p]||p.replace(/\.html$/,'');const out=new URL(p,ORIGIN);
 for(const key of p==='/module'?['c']:p==='/course'?['id']:[])if(u.searchParams.has(key))out.searchParams.set(key,u.searchParams.get(key));
 return out.href;
}
export function publicRedirect(input){
 const u=new URL(input);if(!['shahinictcare.com','www.shahinictcare.com'].includes(u.hostname))return null;
 const path=u.pathname==='/index.html'?'/':u.pathname;
 if(!PUBLIC_PATHS.includes(path)&&!['/module','/course'].includes(path))return null;
 if(u.protocol==='https:'&&u.hostname==='shahinictcare.com'&&u.pathname===path)return null;
 u.protocol='https:';u.hostname='shahinictcare.com';u.pathname=path;return u.href;
}
export async function seoResponse(request,env,assets){
 const u=new URL(request.url),p=u.pathname;
 const privatePage=/^\/(admin|moderator|student|login|offline)(\.html)?\/?$/.test(p);
 if(privatePage){const r=new Response(assets.body,assets);r.headers.set('X-Robots-Tag','noindex, nofollow');return r;}
 if(!assets.ok || !assets.headers.get('content-type')?.includes('text/html'))return assets;
 const path=new URL(canonical(u)).pathname;
 if(!PUBLIC_PATHS.includes(path)&&!['/module','/course'].includes(path))return assets;
 let data=null;
 if(['/','/module','/course'].includes(path)){
  try{const r=await env.SCHOOL.get(env.SCHOOL.idFromName('school-v1')).fetch(new Request(ORIGIN+'/api/public'));if(r.ok)data=await r.json();}catch{}
 }
 let title,description,missing=false;
 if(path==='/free-classes'){title='ফ্রি ICT ক্লাস | Shahin’s ICT Care';description='শাহিন’স আইসিটি কেয়ারের ফ্রি ভিডিও ক্লাস দেখুন। আইসিটি ও অন্যান্য বিষয়ের শেখার উপকরণ খুঁজে নিন।';}
 if(path==='/module'||path==='/course'){
  const c=data&&(path==='/module'?data.courses?.find(c=>c.id===u.searchParams.get('c')&&c.active!==false):data.onlineCourses?.find(c=>c.id===u.searchParams.get('id')&&c.active!==false));
  if(c){const name=c.name||c.title;title=name+' | Shahin’s ICT Care';description=name+' — শাহিন’স আইসিটি কেয়ারের কোর্সের বিস্তারিত, ক্লাস ও ভর্তি তথ্য দেখুন।';}
  else missing=true;
 }
 const link=canonical(u);
 let rewrite=new HTMLRewriter().on('link[rel="canonical"]',{element:e=>e.setAttribute('href',link)}).on('meta[property="og:url"]',{element:e=>e.setAttribute('content',link)});
 if(title)rewrite=rewrite.on('title',{element:e=>e.setInnerContent(title)}).on('meta[property="og:title"],meta[name="twitter:title"]',{element:e=>e.setAttribute('content',title)}).on('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',{element:e=>e.setAttribute('content',description)});
 if(path==='/module')rewrite=rewrite.on('head',{element:e=>e.append('<link rel="canonical" href="'+xml(link)+'">',{html:true})});
 if(path==='/'){
  const s=data?.settings||{},org={'@type':'EducationalOrganization','@id':ORIGIN+'/#organization',name:s.name||"Shahin's ICT Care",alternateName:['Shahin ICT',"Shahin ICT Care",'শাহিন’স আইসিটি কেয়ার','শাহিনস আইসিটি কেয়ার'],url:ORIGIN+'/',logo:ORIGIN+'/images/logo-receipt.png',telephone:s.phone,address:{'@type':'PostalAddress',streetAddress:s.address,addressLocality:'মাদারীপুর',addressCountry:'BD'}};
  const hero={location:s.location,tagline:s.tagline,taglineAccent:s.taglineAccent,intro:s.intro,mentorName:s.mentorName,mentorRole:s.mentorRole};
  rewrite=rewrite.on('[data-s]',{element:e=>{const value=hero[e.getAttribute('data-s')];if(typeof value==='string'&&value.trim())e.setInnerContent(value);}});
  if(s.facebook&&/^https?:\/\//.test(s.facebook))org.sameAs=[s.facebook];
  const graph={'@context':'https://schema.org','@graph':[org,{'@type':'WebSite','@id':ORIGIN+'/#website',url:ORIGIN+'/',name:org.name,alternateName:['Shahin ICT','Shahin ICT Care','শাহিন’স আইসিটি কেয়ার'],inLanguage:'bn-BD',publisher:{'@id':org['@id']}}]};
  rewrite=rewrite.on('head',{element:e=>e.append('<script type="application/ld+json">'+JSON.stringify(graph).replace(/</g,'\\u003c')+'</script>',{html:true})});
 }
 const r=rewrite.transform(assets);if(missing)r.headers.set('X-Robots-Tag','noindex');
 if(u.hostname!=='shahinictcare.com'&&u.hostname!=='www.shahinictcare.com')r.headers.set('X-Robots-Tag','noindex');
 return r;
}
