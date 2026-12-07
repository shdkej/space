import * as T from './lib/three.module.min.js';
export function studio(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;
 const camera=new T.OrthographicCamera();const scene=new T.Scene(),art=new T.Group();scene.add(art);let mode='',on=true,disc;
 const mat=(color,metalness=0,roughness=.65)=>new T.MeshStandardMaterial({color,metalness,roughness});
 function mesh(g,m,x,y,z,parent=art){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
 function box(w,h,d,m,x,y,z,parent){return mesh(new T.BoxGeometry(w,h,d),m,x,y,z,parent)}
 function cyl(rt,rb,h,m,x,y,z,parent){return mesh(new T.CylinderGeometry(rt,rb,h,112),m,x,y,z,parent)}
 function ring(rad,tube,m,x,y,z,parent){const o=mesh(new T.TorusGeometry(rad,tube,10,144),m,x,y,z,parent);o.rotation.x=Math.PI/2;return o}
 function halo(x,z,w,h,color,opacity){
  const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),gr=ctx.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'white');gr.addColorStop(.38,'#999');gr.addColorStop(1,'black');ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
  const m=new T.MeshBasicMaterial({color,alphaMap:new T.CanvasTexture(c),transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending});const o=mesh(new T.PlaneGeometry(w,h),m,x,.012,z);o.rotation.x=-Math.PI/2;o.castShadow=false;
 }
 function build(id,lit,theme='dark'){
  const day=theme==='light';
  while(art.children.length){const o=art.children[0];art.remove(o);o.traverse(n=>{n.geometry?.dispose();n.material?.alphaMap?.dispose();n.material?.dispose();n.shadow?.map?.dispose()})}
  mode=id;on=lit;disc=null;const background=day?0xffffff:0x000000;scene.background=new T.Color(background);scene.fog=new T.FogExp2(background,day?.055:.065);
  art.add(new T.HemisphereLight(day?0xffffff:0xc5c9d0,day?0xd5cfc5:0x827971,day?2.7:lit?.53:.48));const fill=new T.DirectionalLight(0xffedde,.8);fill.position.set(-2,5,5);art.add(fill);
  // Fade the dark floor into the black canvas while allowing it to receive local light and shadow.
  if(day){
   const floor=box(80,.15,80,new T.ShadowMaterial({color:0,opacity:.18}),0,-.08,0);
   floor.castShadow=false;
  }else{
   const falloff=document.createElement('canvas');falloff.width=falloff.height=256;
   const ctx=falloff.getContext('2d');
   const gradient=ctx.createRadialGradient(128,128,0,128,128,128);
   gradient.addColorStop(0,'#fff');gradient.addColorStop(.36,'#ddd');
   gradient.addColorStop(.7,'#555');gradient.addColorStop(1,'#000');
   ctx.fillStyle=gradient;ctx.fillRect(0,0,256,256);
   const floorMat=mat(0x454341,0,.96);
   floorMat.alphaMap=new T.CanvasTexture(falloff);floorMat.transparent=true;floorMat.depthWrite=false;
   const floor=mesh(new T.PlaneGeometry(14,10),floorMat,0,-.004,0);
   floor.rotation.x=-Math.PI/2;floor.castShadow=false;floor.renderOrder=-1;
  }
  if(day){
   const c=document.createElement('canvas');c.width=c.height=128;
   const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
   g.addColorStop(0,'white');g.addColorStop(.48,'#999');g.addColorStop(1,'black');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
   const shadow=mesh(new T.PlaneGeometry(5,3.9),new T.MeshBasicMaterial({color:0,alphaMap:new T.CanvasTexture(c),transparent:true,opacity:.14,depthWrite:false}),0,.011,0);
   shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
  }
  const light=new T.SpotLight(({spot:0xffca85,rim:0x83caff,window:0xd7e7cc,base:0xff9463})[id],lit?145:0,21,id==='spot'?.46:.78,.62,1.7);
  light.position.set(...({spot:[-1,5,2],rim:[1.8,2.8,-2.3],window:[-3,4,2],base:[.8,.6,2.1]})[id]);light.target.position.set(0,.65,0);light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.bias=-.0005;art.add(light,light.target);
  if(id==='spot'){
   cyl(1.62,1.62,.43,mat(0x49453e),0,.215,0);
   const pts=[[0,.46],[.36,.46],[.4,.57],[.53,.61],[.78,.75],[1.03,1.01],[1.20,1.34],[1.17,1.37],[1.08,1.22],[.91,1.04],[.70,.90],[.42,.82],[0,.80]].map(([x,y])=>new T.Vector2(x,y));
   mesh(new T.LatheGeometry(pts,144),mat(0xab8263,.05,.45),0,0,0);if(lit&&!day)halo(0,.12,6,5,0xd49650,.15)
  }else if(id==='rim'){
   const deck=box(3.55,.24,2.84,mat(0x373d41,.25),0,.27,0);deck.rotation.y=-.06;
   disc=new T.Group();disc.position.set(-.23,.48,0);art.add(disc);cyl(1.24,1.24,.11,mat(0x242a31,.3,.34),0,0,0,disc);
   for(let i=0;i<32;i++)ring(.46+i*.024,.006,mat(i%3?0x41484d:0x555c61,.4,.34),0,.06,0,disc);
   cyl(.41,.41,.02,mat(0x8a9ca6),0,.075,0,disc);box(.20,.005,.039,mat(0x313940),.12,.091,0,disc);cyl(.035,.035,.1,mat(0xb6b8b8,.6),0,.1,0,disc);
   cyl(.14,.16,.26,mat(0x69747c,.4),1.32,.52,-.76);const arm=box(.07,.065,1.4,mat(0xacb4b9,.4),1.09,.67,-.12);arm.rotation.y=-.35;
   if(lit&&!day)halo(.25,-.65,5.8,3.6,0x6eaad5,.17)
  }else if(id==='window'){
   const colors=[0x676656,0x8c8075,0x515c53,0xddd0a8,0x686359,0x77715d,0x968977];let x=-1.35;
   colors.forEach((c,i)=>{const w=[.34,.27,.44,.20,.4,.32,.26][i],h=[1.65,2.2,1.88,2.3,2.04,1.72,2.05][i];const o=new T.Group();art.add(o);o.position.set(x+w/2,.35,0);if(i===6)o.rotation.z=-.15;box(w,h,.83,mat(c),0,h/2,0,o);box(w*.62,.035,.014,mat(0xc9c5b7),0,h*.76,.422,o);box(w*.5,.018,.014,mat(0xc9c5b7),0,h*.70,.422,o);x+=w+.033});
   box(3.7,.35,1.45,mat(0x514b42),0,.175,0);
   if(lit){for(let i=0;i<4;i++){const bar=box(.14,.08,6,mat(0x000000),-2.1+i*.5,3.05,-.2);bar.rotation.y=.65;bar.material.colorWrite=false;bar.material.depthWrite=false}}
  }else{
   cyl(1.38,1.28,.18,mat(0x353330,.2),0,.26,0);cyl(1.32,1.37,.71,mat(0x625d55,.35,.35),0,.705,0);cyl(1.20,1.2,.016,mat(0x302f2d,.12),0,1.07,0);
   for(let i=0;i<60;i++){const a=i*Math.PI/30,o=box(i%5?.014:.025,.012,i%5?.06:.14,mat(i%5?0x868079:0xd3c6ad),Math.sin(a)*1.02,1.085,Math.cos(a)*1.02);o.rotation.y=a}
   const pointer=box(.045,.018,.66,mat(0xffbb8a),.17,1.09,-.25);pointer.rotation.y=-.55;
   ring(1.31,.023,new T.MeshBasicMaterial({color:lit?0xffae7d:0x383430}),0,.30,0);if(lit&&!day)halo(.05,.1,4.7,4.5,0xff9756,.54);
  }
  if(lit && id==='base'){const l=new T.PointLight(0xff985c,28,5);l.position.set(0,.20,1.2);art.add(l)}resize()
 }
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);const narrow=w/h<1.05;const vh=narrow?6.8:5.2,aspect=w/h;camera.left=-vh*aspect/2;camera.right=-camera.left;camera.top=vh/2;camera.bottom=-vh/2;camera.near=.1;camera.far=100;
 camera.position.set(3.0,mode==='rim'||mode==='base'?4.8:3.05,7);camera.lookAt(0,.9,0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 const side=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),up=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1);camera.position.addScaledVector(side,narrow?0:-vh*aspect*.225).addScaledVector(up,narrow?-1.25:0);renderer.render(scene,camera)}
 return {build,resize,turn(a){if(disc){disc.rotation.y=a;renderer.render(scene,camera)}}}
}
