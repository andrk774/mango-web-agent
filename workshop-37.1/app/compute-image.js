'use strict';
// Standard ComfyUI workflow 0.4, using only built-in nodes and the user's local checkpoint.
function imageWorkflow(config, checkpoint, prompt) {
  if (!/^[^/\\:*?"<>|\0-\x1f]{1,145}\.safetensors$/iu.test(checkpoint) || checkpoint.startsWith('.'))
    throw Error('Укажите имя модели .safetensors без пути к папке.');
  if (!prompt.trim() || prompt.length>2000) throw Error('Введите описание изображения.');
  const nodes=[], links=[];
  function add(type,x,y,w,h,widgets,outputs=[]) {
    const id=nodes.length+1;
    nodes.push({id,type,pos:[x,y],size:[w,h],flags:{},order:id-1,mode:0,inputs:[],
      outputs:outputs.map((name,i)=>({name,type:name,links:[],slot_index:i})),
      properties:{'Node name for S&R':type},widgets_values:widgets});
  }
  function wire(from,out,to,name) {
    const source=nodes[from-1].outputs[out], target=nodes[to-1], id=links.length+1;
    links.push([id,from,out,to,target.inputs.length,source.type]);
    target.inputs.push({name,type:source.type,link:id});source.links.push(id);
  }
  add('CheckpointLoaderSimple',20,230,320,115,[checkpoint],['MODEL','CLIP','VAE']);
  add('CLIPTextEncode',395,20,340,170,[prompt],['CONDITIONING']);
  add('CLIPTextEncode',395,240,340,150,[''],['CONDITIONING']);
  add('EmptyLatentImage',395,440,340,115,[config.edge,config.edge,config.batch],['LATENT']);
  add('KSampler',795,140,315,285,[371,'fixed',config.steps,6,'euler','normal',1],['LATENT']);
  add(config.tiles?'VAEDecodeTiled':'VAEDecode',1170,200,245,185,config.tiles?[256,64,64,8]:[],['IMAGE']);
  add('SaveImage',1480,175,330,300,['Mango']);
  wire(1,1,2,'clip');wire(1,1,3,'clip');wire(1,0,5,'model');wire(2,0,5,'positive');
  wire(3,0,5,'negative');wire(4,0,5,'latent_image');wire(5,0,6,'samples');
  wire(1,2,6,'vae');wire(6,0,7,'images');
  return {last_node_id:nodes.length,last_link_id:links.length,nodes,links,groups:[],config:{},
          extra:{ds:{scale:.68,offset:[25,100]}},version:.4};
}
