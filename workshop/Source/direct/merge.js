// Same Y.Text("body") and code-point edits as Mango Direct / tools/studio/app.js.
// Input is bounded plain text. Do not apply binary updates from network peers.
import * as Y from 'yjs'
function span(base,draft){
 const prev=Array.from(base),next=Array.from(draft)
 let head=0,tail=0,limit=Math.min(prev.length,next.length)
 while(head<limit&&prev[head]===next[head])head++
 while(tail<limit-head&&prev[prev.length-tail-1]===next[next.length-tail-1])tail++
 return {start:prev.slice(0,head).join('').length,end:prev.slice(0,prev.length-tail).join('').length,insert:next.slice(head,next.length-tail).join('')}
}
function branch(seed,{start,end,insert}){
 const copy=new Y.Doc()
 try{
  Y.applyUpdate(copy,seed)
  const text=copy.getText('body'),v=Y.encodeStateVector(copy)
  copy.transact(()=>{
   if(end>start)text.delete(start,end-start)
   if(insert)text.insert(start,insert)
  },'local')
  return Y.encodeStateAsUpdate(copy,v)
 }finally{copy.destroy()}
}
export function suggest({field,base,local,other}){
 const length={plan:8000,criteria:1200,title:4000,ocr:24000}[field]
 if(!length||[base,local,other].some(x=>typeof x!=='string'||x.length>length)||local===other)return null
 if(other===base)return local
 if(local===base)return other
 const [a,b]=[span(base,local),span(base,other)].sort((x,y)=>x.start-y.start)
 if(a.end>b.start||a.start===b.start)return null
 const doc=new Y.Doc()
 try{
  const text=doc.getText('body')
  if(base)text.insert(0,base)
  const seed=Y.encodeStateAsUpdate(doc)
  const merged=Y.mergeUpdates([branch(seed,a),branch(seed,b)])
  Y.applyUpdate(doc,merged,'remote')
  const result=text.toString()
  const expected=base.slice(0,a.start)+a.insert+base.slice(a.end,b.start)+b.insert+base.slice(b.end)
  return result===expected&&result.length<=length?result:null
 }finally{doc.destroy()}
}
