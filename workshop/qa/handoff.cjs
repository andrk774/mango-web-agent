const assert=require('node:assert/strict'),path=require('node:path');
const I=process.env.I,git=require(path.join(I,'project-git')),flow=require(path.join(I,'handoff'));
const root=process.argv[2],fs=require('node:fs');
(async()=>{
 const plans=await flow.workshopPlans(root);
 assert.equal(plans.length,1);
 const v={window:{showWarningMessage:async (...args)=>args.at(-1),showQuickPick:async a=>a.find(v=>v.fromWorkshop)||a[0],showInputBox:async obj=>obj.value}};
 const assistant={root:()=>root,messages:[{role:'user',text:'private history'}]};
 const w={store:()=>({read:async()=>({plans:[],projectRules:['hidden.md']})}),workspace:()=>({read:async name=>({path:name,text:fs.readFileSync(path.join(root,name),'utf8')})})};
 const d=await flow.draft(v,w,assistant);
 assert.equal(d.task.budget,0);assert.equal(d.conversation.length,0);assert.equal(d.task.acceptance.length,1);
 assert.equal(d.project.source_sha,(await git.identity(root)).source_sha);console.log(JSON.stringify(d))
})().catch(e=>{console.error(e);process.exitCode=1});
