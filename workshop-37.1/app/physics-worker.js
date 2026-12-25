import {integrate} from './physics-kernel.js';
self.onmessage = ({data:{part,params,first,end,start}}) => {
  const result=integrate(part,params,first,end,start);
  self.postMessage(result,[result.buffer]);
};
