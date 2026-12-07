import * as THREE from '../lib/three.module.min.js';
// Render the same raised matte key with four independent lighting rigs.
export function makeRenderer() {
 const r=new THREE.WebGLRenderer({alpha:true,antialias:false,preserveDrawingBuffer:true,premultipliedAlpha:false});
 r.setSize(678,318,false);
 const mat=new THREE.ShaderMaterial({transparent:true,depthTest:false,uniforms:{rig:{value:0},state:{value:1}},vertexShader:'varying vec2 uvp;void main(){uvp=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
 varying vec2 uvp; uniform int rig,state;
 float outline(vec2 p){vec2 q=abs(p)-vec2(79.,18.);return length(max(q,0.))+min(max(q.x,q.y),0.)-6.;}
 void main(){
  vec2 p=(uvp-.5)*vec2(226.,106.);
  float d=outline(p),alpha=1.-smoothstep(-.4,.4,d);
  float edge=1.-smoothstep(.3,1.3,-d);
  vec3 neutral=vec3(state==3?.13:.158)+vec3(.073*edge);
  vec3 tint=rig==0?vec3(.98,.75,.45):rig==1?vec3(.55,.81,1.):rig==2?vec3(.80,.88,.73):vec3(1.,.56,.32);
  float field=0.;
  if(rig==0){field=exp(-pow((p.x+24.)/50.,2.))*exp(-abs(24.-p.y)/6.);}
  else if(rig==1){field=exp(-abs(85.-p.x)/8.)*exp(-pow((p.y-2.)/19.,2.));}
  else if(rig==2){field=.43*exp(-pow((p.x+.6*p.y+27.)/13.,2.));}
  else{field=exp(-pow((p.x-5.)/54.,2.))*exp(-abs(p.y+24.)/6.);}
  float intensity=state==0?0.:state==2?.52:state==3?.28:.40;
  gl_FragColor=vec4(neutral+tint*intensity*field,alpha);
 }`});
 const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat));const cam=new THREE.Camera();
 return {image(i,j){mat.uniforms.rig.value=i;mat.uniforms.state.value=j;r.render(s,cam);return r.domElement.toDataURL('image/png').split(',')[1]},dispose(){r.dispose();r.forceContextLoss()}};
}
