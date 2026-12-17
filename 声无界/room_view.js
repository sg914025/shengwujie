// 张轩博 · 实测房间包围面与彩色点云。长度单位为米。
function clearRoomGL(renderer){
 const gl=renderer.getContext();
 gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
 gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
 renderer.dispose()
}
function worldSize(r){return r.turns%2?[r.depth,r.width]:[r.width,r.depth]}
function roomCloud(r,emit){
 const raw=atob(r.cloud);
 for(let i=0;i<raw.length-5;i+=6){
  const n=k=>raw.charCodeAt(i+k);
  emit((n(0)/255-.5)*r.width,n(1)/255*r.height,(n(2)/255-.5)*r.depth,n(3),n(4),n(5))
 }
}
function levelOffsets(rooms){
 const base=Math.min(...rooms.map(roomLevel)),offset=new Map([[base,0]]);
 for(let n=base;n<Math.max(...rooms.map(roomLevel));n++){
  const heights=rooms.filter(r=>roomLevel(r)===n).map(r=>r.height);
  offset.set(n+1,offset.get(n)+(heights.length?Math.max(...heights):2.75)+.22)
 }
 return rooms.map(r=>offset.get(roomLevel(r)))
}
function exportRooms(rooms){
 const offsets=levelOffsets(rooms);
 const lines=['ply','format ascii 1.0','comment Author: 张轩博','comment SoundHome - estimated, units in meters','element vertex '+rooms.reduce((n,r)=>n+r.points,0),'property float x','property float y','property float z','property uchar red','property uchar green','property uchar blue','end_header'];
 for(const [i,r] of rooms.entries()){
  const a=r.turns*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
  roomCloud(r,(x,y,z,R,G,B)=>lines.push([(x*c+z*s+r.x).toFixed(3),(-z*c+x*s-r.z).toFixed(3),(y+offsets[i]).toFixed(3),R,G,B].join(' ')))
 }
 download(new Blob([lines.join('\n')+'\n'],{type:'application/octet-stream'}),'声无界-房间点云.ply')
}
function buildRooms(el,pins,rooms,onSelect=()=>{},showCloud=true){
 const T=THREE,scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,6,-6,.01,250);
 const renderer=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=T.SRGBColorSpace;
 const offsets=levelOffsets(rooms),groups=[],stairs=[];
 const floors=[],clouds=[],walls=[],bounds=new T.Box3(),labels=[];
 scene.add(new T.HemisphereLight(0xf4fbff,0x7fabc3,1.95));
 const sun=new T.DirectionalLight(0xfff7db,1.65);sun.position.set(-3,9,2);scene.add(sun);
 let disposed=false;let display=3;
 const stepped=new Set(rooms.map(roomLevel)).size>1;
 const initialAngle=stepped?-.34:.52;
 let yaw=initialAngle,pitch=.68,zoom=1,flat=false,chosen=-1,active=-1,af=0,drag;
 rooms.forEach((r,i)=>{
  const group=new T.Group();scene.add(group);groups.push(group);group.position.set(r.x,offsets[i],r.z);group.rotation.y=r.turns*Math.PI/2;
  const w=r.width,d=r.depth,h=r.height;
  function slab(x,y,z,W,H,D,c){
   const mesh=new T.Mesh(new T.BoxGeometry(W,H,D),new T.MeshStandardMaterial({color:c,roughness:.86}));
   mesh.position.set(x,y,z);group.add(mesh);return mesh
  }
  slab(0,-.145,0,w+.045,.19,d+.045,'#031933');
  blueprint.frame(group,w+.046,d+.046,-.17);
  const floor=slab(0,-.035,0,w,.065,d,'#093853');
  floor.material.dispose();floor.material=blueprint.panel(w,d);floors.push(floor);
  for(const side of [-1,1]){
   for(const axis of [0,1]){
    const x=axis?side*w/2:0,z=axis?0:side*d/2;
    let wall=slab(x,h/2,z,axis?.072:w+.065,h,axis?d+.05:.072,'#adc6d2');
    wall.material.dispose();wall.material=blueprint.panel(axis?d:w,h,true);
    const rail=slab(x,h,z,axis?.086:w+.076,.028,axis?d+.055:.086,'#29d9ff');
    const edges=new T.LineSegments(new T.EdgesGeometry(wall.geometry),new T.LineBasicMaterial({color:0x4deaff,transparent:true,opacity:.85}));
    wall.add(edges);
    let surface=null;
    if(r.walls){
     const index=(axis?0:2)+(side===1?0:1);
     const image=new T.TextureLoader().load('data:image/jpeg;base64,'+r.walls[index],()=>refresh());
     image.colorSpace=T.SRGBColorSpace;image.repeat.x=-1;image.offset.x=1;image.anisotropy=4;
     surface=new T.Mesh(new T.PlaneGeometry(axis?d:w,h),new T.MeshBasicMaterial({map:image}));
     surface.position.set(x-(axis?side*.04:0),h/2,z-(axis?0:side*.04));
     surface.rotation.y=axis?-side*Math.PI/2:side===1?Math.PI:0;
     group.add(surface)
    }
    walls.push({wall,rail,surface,normal:new T.Vector3(x,0,z).applyAxisAngle(new T.Vector3(0,1,0),group.rotation.y).normalize(),h});
   }
  }
  const xyz=[],rgb=[],color=new T.Color();
  roomCloud(r,(x,y,z,R,G,B)=>{
   xyz.push(x*.975,Math.max(.014,y),z*.975);
   color.setRGB(R/255,G/255,B/255,T.SRGBColorSpace);
   rgb.push(color.r,color.g,color.b)
  });
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mat=new T.PointsMaterial({size:3,sizeAttenuation:false,vertexColors:true});
  const pc=new T.Points(geom,mat);group.add(pc);clouds.push(pc);
  const anchor=new T.Vector3((r.center[0]-.5)*w,.025,(r.center[1]-.5)*d);
  const disc=new T.Mesh(new T.RingGeometry(.085,.13,36),new T.MeshBasicMaterial({color:0xffa934,side:T.DoubleSide}));
  disc.rotation.x=-Math.PI/2;disc.position.copy(anchor);group.add(disc);
  labels.push(new T.Vector3(r.x,offsets[i]+h*.33,r.z));bounds.expandByObject(group)
 });
 // 只连接已确认在不同楼层的相邻房间。示意踏步不参与点云导出。
 rooms.forEach((r,i)=>{
  if(!r.stairFrom)return;
  const j=rooms.findIndex(a=>a.uid===r.stairFrom);
  if(j<0||Math.abs(roomLevel(rooms[j])-roomLevel(r))!==1)return;
  const prev=rooms[j],dx=r.x-prev.x,dz=r.z-prev.z,axis=Math.abs(dx)>Math.abs(dz)?0:1;
  const sign=Math.sign(axis?dz:dx),start=worldSize(prev)[axis]/2,stop=worldSize(r)[axis]/2;
  const run=Math.abs(axis?dz:dx)-start-stop;
  if(run<.15||Math.abs(axis?dx:dz)>.5)return;
  const flight=new T.Group();scene.add(flight);stairs.push(flight);
  flight.position.set(prev.x+(axis?0:start*sign),offsets[j],prev.z+(axis?start*sign:0));
  flight.rotation.y=axis?-sign*Math.PI/2:sign<0?Math.PI:0;
  const rise=offsets[i]-offsets[j],count=14,edges=[];
  const mat=new T.MeshBasicMaterial({color:0xbc6e1a});
  for(let k=0;k<count;k++){
    const x=run*k/count,y=rise*(k+.5)/count;
    const tread=new T.Mesh(new T.BoxGeometry(run/count,.10,1.18),mat);
    tread.position.set(x+run/count/2,y-.05,0);flight.add(tread);
    edges.push(x,y,-.59,x,y,.59);
    if(k%3===0)for(const n of [-.59,.59])edges.push(x,y,n,x,y+.71,n)
  }
  for(const n of [-.59,.59]){
   edges.push(0,.71,n,run,rise+.71,n);
   const beam=new T.Mesh(new T.BoxGeometry(Math.hypot(run,rise),.12,.12),mat);
   beam.rotation.z=Math.atan2(rise,run);beam.position.set(run/2,rise/2-.11,n);
   flight.add(beam)
  }
  blueprint.paths(flight,edges,0xffc66e,.98)
 });
 const center=bounds.getCenter(new T.Vector3()),span=bounds.getSize(new T.Vector3());
 center.y=span.y*.36;
 const radius=Math.hypot(span.x,span.z);
 const field=new T.Group();scene.add(field);
 const signal=blueprint.field(field,center,radius,-.27);

 function level(f){
   const box=new T.Box3();
   groups.forEach((g,i)=>{
     g.visible=f===null||roomLevel(rooms[i])===f;
     if(!g.visible)return;
     const [w,d]=worldSize(rooms[i]),r=rooms[i];
     for(const k of [-1,1])box.expandByPoint(new T.Vector3(r.x+k*w/2,offsets[i]+(k>0?r.height:-.24),r.z+k*d/2))
   });
   stairs.forEach(t=>t.visible=f===null);
   if(!box.isEmpty()){
    box.getCenter(center);box.getSize(span);center.y-=span.y*.14;
    const base=field.children[0];base.position.set(center.x,box.min.y-.03,center.z);
    base.scale.setScalar(Math.hypot(span.x,span.z)/12)
   }
   refresh()
 }
 function render(){
  const w=el.clientWidth,h=el.clientHeight;if(w<1||h<1)return;
  renderer.setSize(w,h,false);
  const a=flat?0:yaw,b=flat?Math.PI/2-.0001:pitch;
  const dir=new T.Vector3(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
  camera.position.copy(center).addScaledVector(dir,Math.max(36,radius+span.y+4));camera.lookAt(center);
  const width=Math.abs(Math.cos(a))*span.x+Math.abs(Math.sin(a))*span.z;
  const height=(Math.abs(Math.cos(a))*span.z+Math.abs(Math.sin(a))*span.x)*Math.sin(b)+span.y*Math.cos(b);
  const size=Math.max(width*1.18,height*w/h*1.17)/zoom;
  camera.left=-size/2;camera.right=size/2;camera.top=size*h/w/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();
  walls.forEach(({wall,rail,surface,normal,h})=>{
   const high=!flat&&dir.dot(normal)<-.02;
   if(surface)surface.visible=high&&display===0;
   const y=high?h:Math.min(.14,h*.08);wall.position.y=y/2;wall.scale.y=y/h;rail.position.y=y;
  });
  clouds.forEach((c,i)=>{
   const blue=display===3,mat=c.material;
   c.visible=display===1||blue;
   if(mat.vertexColors===blue){
    mat.vertexColors=!blue;mat.transparent=blue;mat.depthWrite=!blue;
    mat.blending=blue?T.AdditiveBlending:T.NormalBlending;
    mat.opacity=blue?(rooms.length>1?.46:.73):1;mat.color.set(blue?0x23d6ff:0xffffff);mat.needsUpdate=true
   }
   mat.size=Math.max(blue?.92:1.35,Math.min(blue?2.7:6,w/size*Math.max(rooms[i].width,rooms[i].depth)/(blue?195:125)))
  });
  floors.forEach((o,i)=>o.material.color.set(i===active?'#ffbd7c':i===chosen?'#ffffff':'#91b2cb'));
  signal(groups[active]?.visible?labels[active]:null,a,!rooms[active]?1:Math.min(rooms[active].width,rooms[active].depth)*.31,flat);
  renderer.render(scene,camera);
  labels.forEach((p,i)=>{
   const tag=pins?.querySelector('[data-zone="'+i+'"]');if(!tag)return;
   const point=p.clone().project(camera);tag.style.left=(point.x+1)*50+'%';tag.style.top=(1-point.y)*50+'%'
  })
 }
 const refresh=()=>{if(disposed)return;cancelAnimationFrame(af);af=requestAnimationFrame(render)};
 const resize=new ResizeObserver(refresh);resize.observe(el);
 function command(k){
  if(k==='top')flat=!flat;
  if(k==='turn'){flat=false;yaw+=Math.PI/4}
  if(k==='reset'){yaw=initialAngle;pitch=.68;zoom=1;flat=false}
  if(k==='in'||k==='out')zoom=Math.min(2.6,Math.max(.6,zoom*(k==='in'?1.16:1/1.16)));
  if(k==='cloud')display=display===1?2:1;
  if(['photo','dots','plain','blue'].includes(k))display=['photo','dots','plain','blue'].indexOf(k);
  refresh();return flat
 }
 el.onwheel=e=>{e.preventDefault();command(e.deltaY>0?'out':'in')};
 el.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,pitch];el.setPointerCapture(e.pointerId)};
 el.onpointermove=e=>{if(!drag||flat)return;yaw=drag[2]-(e.clientX-drag[0])*.009;pitch=Math.max(.24,Math.min(1.49,drag[3]+(e.clientY-drag[1])*.006));refresh()};
 el.onpointercancel=()=>drag=null;
 el.onpointerup=e=>{
  if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5){
   const ray=new T.Raycaster();ray.setFromCamera({x:e.offsetX/el.clientWidth*2-1,y:1-e.offsetY/el.clientHeight*2},camera);
   const m=ray.intersectObjects(floors.filter(o=>o.parent.visible))[0];if(m)onSelect(floors.indexOf(m.object))
  }drag=null
 };
 refresh();
 return {command,level,update(i,j){chosen=i;active=j;refresh()},dispose(){
  disposed=true;resize.disconnect();cancelAnimationFrame(af);blueprint.dispose(scene);renderer.resetState();clearRoomGL(renderer);
  el.onpointerdown=el.onpointermove=el.onpointerup=el.onpointercancel=el.onwheel=null
 }}
}
