// 张轩博 · 正交投影的五区室内模型。单位为场景坐标，不作实测距离。
function apartment(el,pins,select,layout){
 const zones=[[-1.55,1.8,6.9,3.86],[-3.16,-1.8,3.68,3.28],[.35,-1.8,3.22,3.28],[3.54,-1.8,2.92,3.28],[3.52,1.8,2.94,3.86]];
 const T=THREE,scene=new T.Scene(),cam=new T.OrthographicCamera(-7,7,5,-5,.1,100);
 const renderer=new T.WebGLRenderer({canvas:el,antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
 const main=new T.Group();scene.add(main);
 const materials=new Map(),shapes=new Map();
 function mat(c){
  if(typeof c!=='string')return c;
  if(!materials.has(c)){
   const tone=new T.Color(c),k=tone.getHSL({}).l;
   const shade=new T.Color('#04172d').lerp(new T.Color('#126483'),Math.pow(k,1.3));
   if(['#327e68','#63a069','#398563'].includes(c))shade.set('#13868a');
   if(['#ffda81','#ffcc74'].includes(c))shade.set('#ffb150');
   if(c==='#91c8e5')shade.set('#0da2d6');
   materials.set(c,new T.MeshStandardMaterial({color:shade,roughness:.6,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}))
  }
  return materials.get(c)
 }
 function put(geo,x,y,z,c,ry=0){
  const obj=new T.Mesh(geo,mat(c));obj.position.set(x,y,z);obj.rotation.y=ry;obj.castShadow=obj.receiveShadow=true;main.add(obj);return obj
 }
 function box(x,y,z,w,h,d,c,r=0,rot=0){
  const key=[w,h,d,r].join();
  if(!shapes.has(key)){
   const k=r?6:1,g=new T.BoxGeometry(w,h,d,k,k,k);
   if(r){
    r=Math.min(r,w/2,h/2,d/2);
    const v=g.attributes.position,n=g.attributes.normal;
    const hi=new T.Vector3(w/2-r,h/2-r,d/2-r),lo=hi.clone().negate();
    for(let i=0;i<v.count;i++){
     let p=new T.Vector3().fromBufferAttribute(v,i),center=p.clone().clamp(lo,hi),normal=p.sub(center).normalize();
     n.setXYZ(i,normal.x,normal.y,normal.z);center.addScaledVector(normal,r);v.setXYZ(i,center.x,center.y,center.z)
    }
   }
   shapes.set(key,g)
  }
  return put(shapes.get(key),x,y,z,c,rot)
 }
 function cyl(x,y,z,r,h,c,b=r){return put(new T.CylinderGeometry(r,b,h,28),x,y,z,c)}
 function ball(x,y,z,w,h,d,c){let o=put(new T.SphereGeometry(1,14,10),x,y,z,c);o.scale.set(w,h,d);return o}
 const wax='#f4e4c4',wood='#bc8052',oak='#e6b579',steel='#425169',white='#ffeeda',dark='#253448',sage='#57958e',sky='#7cacc8';
 scene.add(new T.HemisphereLight(0xc2f4ff,0x4379b2,1.45));
 const sun=new T.DirectionalLight(0xd0faff,1.45);sun.position.set(-5,12,6);scene.add(sun);
 const fill=new T.DirectionalLight(0x27ddff,1.1);fill.position.set(4,6,-6);scene.add(fill);
 const signal=blueprint.field(scene,new T.Vector3(),12,-.62);
 const shell=new Set(),trim=new Set();
 const plinth=box(0,-.32,0,10.45,.46,7.55,'#152338',.075);shell.add(plinth);
 trim.add(box(0,-.44,0,10.47,.032,7.57,new T.MeshBasicMaterial({color:0x12a6dc})));
 shell.add(box(0,-.12,0,10.37,.16,7.47,'#324861',.05));
 shell.add(box(0,-.049,0,10.16,.1,7.25,blueprint.panel(10.16,7.25)));
 const cap=new T.MeshBasicMaterial({color:0x40e1ff});
 function wall(x,z,w,d,h){
  shell.add(box(x,h/2,z,w,h,d,blueprint.panel(Math.max(w,d),h,true)));
  trim.add(box(x,h+.017,z,w+.015,.027,d+.015,cap))
 }
 // 朝向观察者的墙做剖切，后墙开窗。
 wall(0,-3.57,10.16,.14,1.82);
 wall(-5,0,.14,7.2,1.28);wall(5,0,.14,7.2,.50);
 wall(0,3.57,10.16,.14,.21);
 wall(-1.25,-1.91,.12,3.32,1.12);wall(2,-1.91,.12,3.32,1.25);
 wall(-3.72,-.23,2.58,.13,.68);wall(-.74,-.23,1.36,.13,.68);wall(1.53,-.23,1,.13,.68);wall(4.04,-.23,2,.13,.68);
 wall(2,.26,.14,1.06,.7);wall(2,2.86,.14,1.42,.7);
 function windowAt(x,w){
  box(x,1.15,-3.46,w+.14,1.18,.07,white);
  box(x,1.15,-3.405,w,1.05,.04,'#91c8e5');
  box(x,.6,-3.34,w+.2,.065,.23,white);
  for(let t of [-.25,0,.25])box(x+w*t,1.15,-3.376,.036,1.07,.054,white);
  box(x,1.14,-3.375,w,.032,.06,white)
 }
 windowAt(.34,2.2);windowAt(3.45,1.64);
 function plant(x,z,s=1,y=0){
   cyl(x,y+.19*s,z,.22*s,.38*s,white,.14*s);cyl(x,y+.38*s,z,.19*s,.018,'#725038');
   for(let i=0;i<10;i++){
    const a=i*2.4,rad=(i%3*.06+.1)*s;
    const leaf=ball(x+Math.cos(a)*rad,y+(.67+.095*(i%4))*s,z+Math.sin(a)*rad,.11*s,(.32+.04*(i%3))*s,.085*s,['#327e68','#63a069','#398563'][i%3]);
    leaf.rotation.z=-Math.cos(a)*.62;leaf.rotation.x=Math.sin(a)*.62
   }
 }
 function rug(x,z,w,d,c){
   box(x,.033,z,w,.045,d,c,.02);
   for(const dx of [-1,1])for(let i=0;i<2;i++)box(x+dx*(w/2-.09-.055*i),.058,z,.022,.008,d-.1,'#f0dfc3');
   for(const dz of [-1,1])for(let i=0;i<2;i++)box(x,.058,z+dz*(d/2-.09-.055*i),w-.1,.008,.022,'#f0dfc3')
 }
 function lamp(x,y,z){
  cyl(x,y+.04,z,.117,.065,wood);cyl(x,y+.17,z,.021,.28,wood);cyl(x,y+.35,z,.135,.21,'#ffda81',.19)
 }
 // 卧室
 rug(-3.29,-1.85,2.77,2.97,'#b9a894');box(-3.32,.27,-1.93,2.03,.38,2.56,wood,.08);box(-3.32,.68,-3.19,2.14,1.16,.16,'#ac7451',.055);
 box(-3.32,.52,-1.92,2.02,.31,2.48,white,.11);box(-3.32,.69,-1.56,2.11,.21,1.87,'#7ba6c5',.1);
 box(-3.32,.806,-2.26,2.12,.11,.29,'#bccfde',.05);box(-3.32,.82,-.97,2.09,.06,.42,'#dd976d',.028);
 for(const k of [-1,1]){
  box(-3.32+k*.48,.78,-2.77,.87,.25,.51,white,.122,.04*k);
  box(-3.32+k*1.36,.29,-2.91,.51,.54,.59,oak,.04);lamp(-3.32+k*1.36,.56,-2.92)
 }
 for(let k of [-1,1]){box(-3.32+k*.37,1.44,-3.46,.61,.64,.06,wood);box(-3.32+k*.37,1.44,-3.415,.53,.56,.04,white);ball(-3.32+k*.37,1.42,-3.38,.17,.17,.02,k===1?sage:'#e79753')}
 // 书房
 for(let x of [-.36,1.37])for(let z of [-3.04,-2.43])box(x,.43,z,.08,.82,.08,steel);
 box(.49,.87,-2.74,2.04,.115,.9,oak,.035);
 box(.42,1.28,-2.98,.94,.57,.085,dark,.035);box(.42,1.28,-2.93,.84,.47,.02,'#649cb9');
 box(.42,1,-2.98,.07,.24,.08,steel);box(.45,.949,-2.48,.65,.04,.22,steel,.019);plant(1.23,-2.83,.42,.93);
 cyl(.48,.27,-1.9,.055,.46,steel);box(.48,.55,-1.9,.68,.17,.64,'#516582',.08);box(.48,.87,-1.62,.65,.64,.12,'#44526b',.055);
 box(-.93,.69,-2.07,.47,1.38,2.02,wood,.025);
 for(let k=0;k<3;k++){box(-.67,.29+k*.435,-2.07,.07,.37,1.86,dark);
 for(let i=0;i<10;i++)box(-.62,.285+k*.435,-2.91+i*.18,.18,.29-i%3*.03,.128,[wax,sage,sky,'#d47148'][i%4],.008)}
 plant(1.49,-.77,.78);
 // 厨房
 box(3.51,.43,-3,2.81,.82,.83,sage);box(3.51,.88,-3,2.85,.09,.91,white,.025);
 for(let i=0;i<4;i++){box(2.48+i*.67,.44,-2.566,.63,.73,.035,'#77a99c');box(2.48+i*.67,.71,-2.54,.24,.037,.035,steel)}
 box(3.31,.941,-2.96,.83,.034,.55,steel,.016);box(3.31,.966,-2.96,.72,.025,.45,'#95a6ac');
 cyl(3.32,1.12,-3.27,.032,.39,steel);box(3.32,1.3,-3.14,.06,.06,.29,steel);
 box(4.5,.44,-1.92,.81,.85,1.66,sage);box(4.5,.89,-1.92,.89,.09,1.67,white,.025);
 box(4.47,.95,-1.83,.66,.035,1.15,dark,.014);
 for(let z of [-1.56,-2.12]){cyl(4.47,.98,z,.216,.026,steel);cyl(4.47,1,z,.17,.023,dark)}
 box(2.55,.91,-1.03,.84,1.8,.86,'#c6d2d4',.065);box(2.55,1.21,-.592,.83,.034,.02,steel);box(2.85,.85,-.578,.04,.46,.055,steel);plant(4.23,-3,.53,.93);
 // 客厅
 rug(-2.37,1.75,3.62,2.66,'#7b9596');
 box(-2.47,.32,.57,3.28,.54,1.08,'#477878',.12);box(-2.47,.77,.16,3.26,.82,.26,'#457a7d',.125);
 for(let i=0;i<3;i++){box(-3.46+i*.99,.622,.68,.972,.24,.81,'#77b4af',.105);let p=box(-3.46+i*.99,.91,.38,.94,.65,.27,'#69a6a2',.12);p.rotation.x=-.18}
 for(let dir of [-1,1]){box(-2.47+dir*1.57,.65,.63,.25,.68,1.12,'#5e9d98',.11);let p=box(-2.47+dir*1.17,.98,.67,.48,.48,.19,dir===1?'#fdb560':wax,.09,.3*dir);p.rotation.z=.25*dir}
 box(-3.72,.4,1.39,.94,.55,1.27,'#629d99',.11);box(-3.72,.68,1.46,.94,.18,1.1,'#7db3ae',.088);
 cyl(-2.08,.27,1.93,.39,.38,wood,.34);cyl(-2.08,.5,1.93,.65,.1,wax);plant(-2.16,1.91,.37,.55);box(-1.84,.58,2.12,.32,.055,.24,'#da845c',.018,.32);
 box(-2.46,.22,3.12,2.86,.37,.53,oak,.036);box(-2.46,.9,3.16,1.94,1.01,.074,dark,.028);box(-2.46,.89,3.207,1.78,.86,.021,'#344259');
 plant(-4.51,2.88,1.15);plant(-4.52,.22,.83);
 cyl(.71,.47,1.57,.19,.85,wood,.34);cyl(.71,.93,1.57,.78,.09,oak);plant(.7,1.55,.48,.98);
 for(const k of [-1,1]){
  box(.71,.53,1.57+k*.92,.64,.12,.53,wax,.05);box(.71,.81,1.57+k*1.15,.63,.57,.09,wood,.04);
  for(let x of [.49,.93])for(let z of [-.16,.16])box(x,.27,1.57+k*.92+z,.055,.51,.055,wood)
 }
 // 玄关
 rug(3.53,2.44,1.55,1.04,'#c28157');
 box(4.57,.51,.8,.63,1,1.69,oak,.045);box(4.57,1.05,.8,.74,.09,1.76,wax,.018);plant(4.57,.39,.6,1.1);
 box(4.97,1.06,2.51,.15,2.07,1.28,wood,.025);box(4.875,1.06,2.51,.08,1.87,1.08,'#955a38');ball(4.79,.99,2.87,.068,.068,.068,'#ffcc74');
 box(2.44,.29,.28,.57,.55,.76,white,.08);plant(2.51,.28,.78,.58);
 const tint=zones.map(([x,z,w,d])=>{
   const m=new T.MeshBasicMaterial({transparent:true,opacity:.15,color:0x59e6dc,depthWrite:false});
   const a=put(new T.PlaneGeometry(w-.06,d-.06),x,.069,z,m);a.rotation.x=-Math.PI/2;a.castShadow=false;return a
 });
 // 以纵向和横向隔墙为分界缩放各区，外壳尺寸保持不变。
 const original=main.children.map(o=>[o,o.position.x,o.position.z,o.scale.x,o.scale.z]);
 const anchors=zones.map(([x,z])=>[x,z]);
 function reshape({side=0,depth=0,mirror=false}={}){
  const west=1+side/7,east=1-side/3,north=1+depth/3.34,south=1-depth/3.8;
  const X=x=>x<2?-5+(x+5)*west:5+(x-5)*east;
  const Z=z=>z<-.23?-3.57+(z+3.57)*north:3.57+(z-3.57)*south;
  for(const [o,x,z,sx,sz] of original){
   const g=o.geometry.parameters,span=g.width||0,long=g.depth||0;
   const entire=span>9||long>7;
   if(entire)continue;
   o.position.x=X(x);o.position.z=Z(z);
   o.scale.x=sx*(x<2?west:east);
   if(o.geometry.type==='PlaneGeometry')o.scale.y=z<-.23?north:south;
   else o.scale.z=sz*(z<-.23?north:south)
  }
  main.scale.x=mirror?-1:1;
  anchors.forEach(([x,z],i)=>{zones[i][0]=X(x)*main.scale.x;zones[i][1]=Z(z)})
 }
 // 合并模型边线，调整隔墙时重算顶点，不在旋转时重复建模。
 const outlines=new T.Group();scene.add(outlines);
 function trace(){
  blueprint.dispose(outlines);outlines.clear();main.updateMatrixWorld(true);
  const major=[],detail=[],marks=[],pt=new T.Vector3();
  const cache=new Map();
  for(const o of main.children){
   const g=o.geometry;
   if(trim.has(o)||g.type==='PlaneGeometry'||g.type==='SphereGeometry')continue;
   if(!cache.has(g))cache.set(g,new T.EdgesGeometry(g,32));
   const pos=cache.get(g).getAttribute('position'),arr=shell.has(o)?major:detail;
   for(let i=0;i<pos.count;i++){
    pt.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);arr.push(pt.x,pt.y,pt.z);
    if(shell.has(o)&&i%2===0)marks.push(pt.x,pt.y,pt.z)
   }
  }
  cache.forEach(g=>g.dispose());
  blueprint.paths(outlines,major,0x43e5ff,.9);blueprint.paths(outlines,detail,0x20c7ff,.67);
  blueprint.specks(outlines,marks,0x97ffff,2.5,.8)
 }
 reshape(layout);trace();
 let angle=.44,tilt=.70,zoom=1,choice=-1,active=-1,flat=false,raf;
 function draw(){
  const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h,false);
  const t=flat?1.56:tilt,a=flat?0:angle;
  cam.position.set(24*Math.cos(t)*Math.sin(a),24*Math.sin(t)+.55,24*Math.cos(t)*Math.cos(a));cam.lookAt(0,.55,0);
  const span=Math.max(flat?12:13.35,(flat?9.6:10.4)*w/h)/zoom;
  cam.left=-span/2;cam.right=span/2;cam.top=span*h/w/2;cam.bottom=-cam.top;cam.updateProjectionMatrix();
  tint.forEach((o,i)=>{o.visible=i===choice||i===active;o.material.color.set(i===active?0xff8416:0x00bfff);o.material.opacity=i===active?.28:.18});
  const spot=zones[active];
  signal(spot&&new T.Vector3(spot[0],.8,spot[1]),a,1,flat);
  renderer.render(scene,cam);
  zones.forEach(([x,z],i)=>{const v=new T.Vector3(x,i===active?1.06:.86,z).project(cam);const pin=pins.querySelector('[data-zone="'+i+'"]');if(pin){pin.style.left=(v.x+1)*50+'%';pin.style.top=(1-v.y)*50+'%'}})
 }
 function refresh(){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(refresh);observer.observe(el);
 let drag;
 el.onpointerdown=e=>{drag=[e.clientX,e.clientY,angle,tilt];el.setPointerCapture(e.pointerId)};
 el.onpointermove=e=>{if(!drag||flat)return;angle=drag[2]-(e.clientX-drag[0])*.009;tilt=Math.min(1.45,Math.max(.49,drag[3]+(e.clientY-drag[1])*.006));refresh()};
 el.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<6){
   let ray=new T.Raycaster();ray.setFromCamera({x:e.offsetX/el.clientWidth*2-1,y:1-e.offsetY/el.clientHeight*2},cam);
   const hit=ray.intersectObjects(tint)[0];if(hit)select(tint.indexOf(hit.object))
  }
  drag=null
 };
 el.onpointercancel=()=>drag=null;
 function command(k){
   if(k==='reset'){angle=.44;tilt=.70;zoom=1;flat=false}
   if(k==='top')flat=!flat;
   if(k==='in'||k==='out')zoom=Math.min(1.66,Math.max(.7,zoom*(k==='in'?1.13:1/1.13)));
   if(k==='turn'){flat=false;angle+=Math.PI/4}
   refresh();return flat
 }
 el.onwheel=e=>{e.preventDefault();command(e.deltaY>0?'out':'in')};
 refresh();
 return {command,layout(v){reshape(v);trace();refresh()},update(i,j){choice=i;active=j;refresh()},dispose(){
  observer.disconnect();cancelAnimationFrame(raf);
  blueprint.dispose(scene);materials.forEach(m=>m.dispose());renderer.resetState();clearRoomGL(renderer)
 }}
}
