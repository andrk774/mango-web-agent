// Each fragment produces position or velocity. Read back the completed state for
// every step so timing includes the same CPU-visible result as the worker path.
const vertex = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 0., 1.);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D previous;
uniform bool cloth;
uniform float gust, rest, stiff;
out vec4 result;
const float dt=1./120.;
void main() {
  ivec2 cell=ivec2(gl_FragCoord.xy), size=textureSize(previous,0);
  bool speed=(cell.x & 1) == 1;
  cell.x &= ~1;
  vec4 point=texelFetch(previous,cell,0);
  vec3 p=point.xyz;
  vec3 v=texelFetch(previous,cell+ivec2(1,0),0).xyz;
  if (cloth && cell.y>0) {
    vec3 force=vec3(0.,-3.4,gust);
    const ivec2 directions[4]=ivec2[4](ivec2(-2,0),ivec2(2,0),ivec2(0,-1),ivec2(0,1));
    for (int i=0;i<4;i++) {
      ivec2 q=cell+directions[i];
      if (q.x<0 || q.x>=size.x || q.y>=size.y) continue;
      vec3 delta=texelFetch(previous,q,0).xyz-p;
      force+=stiff*(1.-rest/max(1e-6,length(delta)))*delta;
    }
    v=(v+dt*force)*.984;
    p+=dt*v;
  } else if (!cloth) {
    v+=dt*vec3(gust*.12-1.7*p.x-.35*p.z,-9.81,.35*p.x-1.7*p.z);
    v.xz*=.997;
    p+=dt*v;
    if(p.y<.03) {
      p.y=.03;
      v.y=v.y< -3. ? -v.y*.77 : point.w;
    }
  }
  result=speed?vec4(v,0.):vec4(p,point.w);
}`;

export class Compute {
  constructor() {
    const gl=document.createElement('canvas').getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw Error('Требуется WebGL 2 с поддержкой RGBA32F');
    this.gl=gl;
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    this.name=info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'WebGL 2';
    const software=/swiftshader|llvmpipe|softpipe|software|basic render|lavapipe|warp|swrast/i.test(this.name);
    this.label=software?'WebGL · программный':/NVIDIA|AMD|Intel|Radeon|GeForce|Adreno|Apple M|Mali/i.test(this.name)?'GPU · WebGL 2':'WebGL · тип неизвестен';
    const program=gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.uniform={};
    for (const name of ['cloth','gust','rest','stiff']) this.uniform[name]=gl.getUniformLocation(program,name);
    gl.disable(gl.DITHER);
    this.input=gl.createTexture(); this.output=gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER,gl.createFramebuffer());
  }
  step(src,{w,h,cloth,rest,gust}) {
    const {gl,uniform:u}=this;
    if (gl.isContextLost()) throw Error('Контекст WebGL 2 потерян');
    if (this.w!==w || this.h!==h) {
      for (const texture of [this.output,this.input]) {
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,2*w,h,0,gl.RGBA,gl.FLOAT,null);
      }
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.output,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Недоступен буфер WebGL');
      gl.viewport(0,0,2*w,h); this.w=w; this.h=h;
    }
    gl.uniform1i(u.cloth,Number(cloth)); gl.uniform1f(u.gust,gust);
    gl.uniform1f(u.rest,rest); gl.uniform1f(u.stiff,1750*((w-1)/24)**2);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,2*w,h,gl.RGBA,gl.FLOAT,src);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const out=new Float32Array(src.length);
    gl.readPixels(0,0,2*w,h,gl.RGBA,gl.FLOAT,out);
    if (gl.getError()!==gl.NO_ERROR || gl.isContextLost()) throw Error('Сбой вычисления WebGL 2');
    return out;
  }
}
