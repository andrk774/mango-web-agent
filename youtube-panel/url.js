'use strict';
function youtubeAddress(text){
  if(typeof text!=='string'||text.length>2400)return '';
  let url;
  try{url=new URL(text)}catch{return ''}
  if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
  if(url.hostname==='youtu.be'&&/^\/[\w-]{11}$/.test(url.pathname)){
    url.searchParams.set('v',url.pathname.slice(1));url.pathname='/watch';
  }else if(!['www.youtube.com','m.youtube.com','youtube.com'].includes(url.hostname))return '';
  if(!/^\/(?:results\/?|watch|playlist|(?:shorts|live)\/[\w-]{11}\/?|feed\/(?:trending|subscriptions|history))?$/.test(url.pathname))return '';
  const target=new URL('https://www.youtube.com'+url.pathname);
  for(const name of ['v','list','index','t','start','search_query']){
    if(url.searchParams.has(name))target.searchParams.set(name,url.searchParams.get(name));
  }
  return target.href;
}
