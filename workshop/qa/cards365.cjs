const C=require('../app/cards-core.js'),t=require('node:test'),assert=require('node:assert/strict');
const base=C.parse(C.demoText,'JS'),d=base.decks[0],c=d.cards[1];
t('single, multiple, partial, unknown',()=>{
 assert.equal(C.answer(d.cards[0],d.cards[0].correct),true);
 assert.equal(C.answer(c,c.correct.slice().reverse()),true);
 assert.equal(C.answer(c,c.correct.slice(0,1)),false);
 assert.equal(C.answer({...c,correct:[]},c.correct),null);
});
t('TXT, Markdown, JSON, validation',()=>{
 assert.equal(C.source(C.parse(C.source(d),'JS').decks[0]),C.source(d));
 assert.equal(C.parse('## q\n- [x] a\n- [ ] b','MD').decks[0].cards[0].prompt,'q');
 assert.deepEqual(C.parse(JSON.stringify(base)),base);
 assert.throws(()=>C.parse('missing options','TXT'));
 assert.throws(()=>C.parse('{"decks":[],"tries":[],"token":true}'));
});
t('concurrent histories and duplicates',()=>{
 const a=C.make('A',d.cards,d),b=C.make('B',d.cards,d);
 assert.throws(()=>C.validate({decks:[a],tries:[]}));
 const left=C.merge(base,{decks:[d,a],tries:[]}),right=C.merge(base,{decks:[d,b],tries:[]});
 const merged=C.merge(left,right);
 assert.deepEqual(C.heads(merged),[a,b]);assert.deepEqual(merged,C.merge(merged,right));
 assert.throws(()=>C.merge(merged,{decks:[{...d,name:'conflict'}],tries:[]}));
});
t('spaced repetition resets after error',()=>{
 const timeline=[],days=[1,3,7,14];
 for(const [i,interval] of [1,3,7,14,14,1].entries()){
  const at=100+i;
  timeline.push({at,id:C.uid(),picks:i===5?[]:c.correct});
  assert.equal(C.schedule(timeline,c,days),at+interval*86400000);
 }
});

t('unchanged question and option IDs persist across reordered versions',()=>{
 const changed=C.parse(C.source(d),'JS').decks[0].cards;
 changed[1].options.reverse();
 const next=C.revise('JS',changed,d);
 assert.equal(next.cards[1].id,c.id);
 assert.deepEqual(next.cards[1].options,c.options.slice().reverse());
 assert.equal(C.answer(next.cards[1],c.correct),true);
});
