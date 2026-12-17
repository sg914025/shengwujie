// 声无界 · 手语示范员的三维骨架、表情与动作 · 张轩博
function signAvatar(canvas){
 const T=THREE,V=T.Vector3,scene=new T.Scene(),camera=new T.OrthographicCamera(-2,2,2,-2,.1,18);
 camera.position.set(0,0,7);
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
 const materials={},ballGeo=new T.SphereGeometry(1,24,16),pillGeo=new T.CylinderGeometry(1,1,1,16);
 const skin=0xf4ad85,shade=0xd8856b,hair=0x24213a,brow=0x392137,shirt=0x166780,trim=0x143f5b,mint=0x69ecd8;
 function group(parent,x=0,y=0,z=0){const a=new T.Group();a.position.set(x,y,z);parent.add(a);return a}
 function mesh(parent,geo,color){
  const mat=materials[color]||=new T.MeshStandardMaterial({color,roughness:.76});
  const a=new T.Mesh(geo,mat);parent.add(a);return a
 }
 function ball(parent,color,x,y,z,w,h=w,d=w){
  const a=mesh(parent,ballGeo,color);a.position.set(x,y,z);a.scale.set(w,h,d);return a
 }
 function curve(parent,color,points,r){
  const path=new T.CatmullRomCurve3(points.map(v=>new V(...v)));
  return mesh(parent,new T.TubeGeometry(path,16,r,8,false),color)
 }
 const up=new V(0,1,0);
 function link(parent,color,r){
  const a=mesh(parent,pillGeo,color);
  return (p,q)=>{a.position.copy(p).lerp(q,.5);a.scale.set(r,p.distanceTo(q),r);a.quaternion.setFromUnitVectors(up,q.clone().sub(p).normalize())}
 }
 scene.add(new T.HemisphereLight(0xfffaff,0xbbbde6,1.4));
 for(const [x,y,z,i,c] of [[-4,6,4,1.86,0xffebda],[4,2,3,.68,0xc6edff],[1,3,-4,2.3,0x8fdfff]]){
  const light=new T.DirectionalLight(c,i);light.position.set(x,y,z);scene.add(light)
 }
 const body=group(scene),head=group(body,0,1.08,0);
 // 衣领、帽衫与上身
 const profile=[[0,-1.58],[.55,-1.57],[.58,-1.3],[.57,-.63],[.62,-.04],[.68,.23],[.63,.36],[.48,.45],[.29,.51],[0,.51]];
 const torso=mesh(body,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),48),shirt);torso.scale.z=.55;
 ball(body,trim,0,.41,-.1,.57,.19,.4);
 ball(body,skin,0,.58,0,.175,.27,.16);
 curve(body,trim,[[-.44,.44,.13],[-.25,.36,.315],[0,.29,.365],[.25,.36,.315],[.44,.44,.13]],.07);
 curve(body,mint,[[-.32,.365,.32],[0,.244,.395],[.32,.365,.32]],.012);
 for(const side of [-1,1]){
  curve(body,trim,[[.117*side,.27,.405],[.123*side,.1,.38],[.142*side,-.18,.37]],.016);
  ball(body,mint,.142*side,-.19,.37,.021,.038,.021)
 }
 // 头部、耳朵、发髻和五官
 ball(head,hair,0,.085,-.085,.475,.53,.435);
 ball(head,hair,.07,.515,-.22,.246,.213,.217);
 ball(head,skin,0,0,0,.445,.495,.42);
 ball(head,skin,0,-.121,.046,.402,.366,.389);
 ball(head,skin,0,-.104,.426,.046,.052,.055);
 const eyes=[];
 for(const s of [-1,1]){
  ball(head,skin,s*.42,-.068,0,.085,.122,.071);ball(head,shade,s*.442,-.06,.054,.046,.07,.02);
  ball(head,mint,s*.45,-.164,.042,.034);
  const eye=group(head,s*.172,-.02,.391);eyes.push(eye);
  ball(eye,0xfff9f1,0,0,0,.082,.068,.035);
  ball(eye,brow,0,.004,.022,.054,.067,.027);
  ball(eye,0x130e1e,0,0,.036,.035,.05,.022);
  ball(eye,0xffffff,-.014,.023,.059,.014);
  curve(head,brow,[[s*.095,.103,.413],[s*.17,.131,.379],[s*.242,.107,.346]],.016);
  ball(head,0xe98878,s*.258,-.133,.348,.067,.025,.012).rotation.y=s*.56;
  ball(head,hair,s*.392,.142,.095,.064,.215,.167).rotation.z=s*.24
 }
 const lip=curve(head,0x923f4b,[[-.105,-.22,.39],[0,-.253,.402],[.105,-.22,.39]],.014);
 const fringe=ball(head,hair,-.153,.333,.273,.332,.142,.162);fringe.rotation.z=.36;
 ball(head,hair,.267,.301,.258,.201,.12,.115).rotation.z=-.73;
 curve(head,0x403755,[[-.394,.183,.337],[-.235,.331,.421],[.015,.468,.355]],.013);
 function makeArm(side){
  const shoulder=new V(side*.613,.292,0),upper=link(body,shirt,.176),lower=link(body,shirt,.146),cuff=link(body,trim,.132);
  ball(body,shirt,...shoulder.toArray(),.181,.181,.18);
  const joint=ball(body,shirt,0,0,0,.178);
  const palm=group(body);palm.scale.x=-side;
  ball(palm,skin,0,.032,0,.114,.128,.092);
  ball(palm,skin,0,.18,0,.174,.21,.1);
  ball(palm,skin,.053,.149,.052,.108,.132,.068);
  const fingers=[];
  function finger(x,y,z,lengths,r){
   let root=group(palm,x,y,z),arr=[];
   for(const length of lengths){
    arr.push(root);
    const bone=mesh(root,pillGeo,skin);bone.position.y=length/2;bone.scale.set(r,length,r);
    ball(root,skin,0,0,0,r);ball(root,skin,0,length,0,r*.99);
    root=group(root,0,length,0);r*=.93
   }
   return arr
  }
  for(let i=0;i<4;i++){
   const len=[.328,.362,.329,.25][i];
   fingers.push(finger(.123-i*.082,[.303,.32,.309,.277][i],0,[len*.445,len*.31,len*.245],.042-i*.0018))
  }
  const thumb=finger(.104,.118,.066,[.117,.107,.091],.053);
  return (target,rot,curls,abduct=1,thumbBend=0,spread=1)=>{
   // 由手腕目标与肩位求肘点，让肘向外下方弯折。
   const axis=target.clone().sub(shoulder),span=axis.length();axis.normalize();
   const bend=new V(side*.42,-1,-.19);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
   const elbow=shoulder.clone().lerp(target,.5).addScaledVector(bend,Math.sqrt(Math.max(0,.75*.75-span*span/4)));
   joint.position.copy(elbow);upper(shoulder,elbow);
   const edge=target.clone().lerp(elbow,.18);lower(elbow,edge);cuff(edge,target);
   palm.position.copy(target);palm.rotation.set(...rot,'YXZ');
   fingers.forEach((f,i)=>{
    f[0].rotation.z=(i-1.5)*.125*spread;
    f.forEach((bone,j)=>{bone.rotation.x=curls[i]*[1.21,1.52,1.02][j]})
   });
   thumb[0].rotation.set(.18+.8*(1-abduct),0,.87-1.94*abduct);
   thumb[1].rotation.set(.34*(1-abduct),0,.64*(1-abduct)+.22*abduct+thumbBend*.61);
   thumb[2].rotation.set(.11*(1-abduct),0,.32*(1-abduct)+thumbBend*1.06)
  }
 }
 const right=makeArm(-1),left=makeArm(1);
 const rest=[.63,-1.05,.29,.06,1.08,-2.95,.16,.17,.19,.22,.35,0,.12];
 const shapes={'一':[0,1,1,1,0],'二':[0,0,1,1,0],'三':[0,0,1,1,1],'四':[0,0,0,0,0],'五':[0,0,0,0,1],'六':[1,1,1,0,1],'七':[.52,.56,1,1,.24],'八':[0,1,1,1,1],'九':[.65,1,1,1,0],'我爱你':[0,1,1,0,1]};
 function pose(word,t,side){
  const wave=Math.sin(t*Math.PI*4),dip=(1-Math.cos(4*Math.PI*t))/2;
  const a=(x,y,z,rx,ry,rz,curl,thumb,bend=0,spread=.18)=>[x,y,z,rx,ry,rz,...curl,thumb,bend,spread];
  const flat=[0,0,0,0],point=[0,1,1,1],fist=[1,1,1,1];
  const pinch=[.59,.83,.86,.9],lift=smooth(t);
  if(word==='多少钱')return side===1?a(.39,-.13,.76,-1.52,2.16,.02,flat,.55):
    a(.29+.04*wave,.26+.063*wave,.8,.12,1.1,-.34,pinch,.21,.53);
  if(word==='几点'){
   if(side===1)return a(.33,-.07,.68,1.53,-1.46,0,flat,.23);
   const p=a(.31,-.075,.74,.08,.1,-1.57,flat,.14),q=pose('你',t,side);
   return p.map((x,i)=>x+(q[i]-x)*smooth((t-.38)/.33))
  }
  if(word==='睡觉')return a(.29*side+.106,.01+.43*t,.36,-side*.255,-side*1.55,.03*side,flat,.12);
  if(word==='开心')return a(.51+.039*wave,.57+.042*wave,.33,-.3,side*1.22,side*.2,[.19,.19,.19,.19],.45);
  if(word==='不知道')return a(.51+.135*wave,.045,.77,1.53,0,side*.1,flat,.72);
  if(word==='十')return side===-1?a(.12,-.2,.73,.04,-.18,0,point,0):a(.48,.145,.9,0,.1,1.57,point,0);
  if(side===1)return rest;
  if(word==='请问')return a(.34,.29-.14*lift,.52+.48*lift,.14+lift*.93,1.58,-.18,flat,.15);
  if(word==='对不起')return a(.39+.36*lift,.65-.63*lift,.51+.31*lift,.06+lift*.68,1.81,-.21,flat,.14);
  if(word==='难过')return a(.38,.46-.51*lift,.5,.01,2.79,.19,flat,.12);
  if(word==='求助')return a(.64,.21+.04*dip,.53+.48*dip,.42*dip,.08,0,flat,1,0,1.1);
  if(word==='现在')return a(.54,.2-.23*Math.sin(Math.PI*t),.71,1.56,.83,0,flat,.22);
  if(word==='明天')return a(.59,-.05+.62*lift,.48+.52*lift,1.54-.52*lift,.47,0,flat,.22);
  if(word==='回家')return a(.53,.08,.98-.57*lift,1.52,.91,0,flat,.15);
  if(word==='明白')return a(.51,.13-.06*dip,.66+.3*dip,.22+.38*dip,.73,0,pinch,.19,.55);
  if(word==='可以吗')return a(.48,-.22+.41*lift,.71,-1.5,-2.58,0,flat,.38);
  if(word==='厕所')return a(.55,.03+.08*wave,.69,-1.44,-2.22,.17*wave,[1,1,1,0],1,0,1.1);
  if(word==='我很好')return a(.62+.06*wave,.14,.73,.02,.35,1.17+.15*wave,fist,1);
  if(word==='上班'){
   const p=a(.58,.1,.48+.54*smooth(t/.43),1.52,.81,0,flat,.15),q=pose('八',t,side);
   return p.map((x,i)=>x+(q[i]-x)*smooth((t-.44)/.32))
  }
  if(shapes[word]){
   const shape=shapes[word];
   return a(.65,.075,.77,0,word==='九'||word==='七'?1.02:.15,0,shape.slice(0,4),shape[4],0,word==='七'?0:1.1)
  }
  if(word==='我')return a(.5,.17,.76,-.04,.66,-1.86,point,0);
  if(word==='你')return a(.52,.18,.75,1.18,.36,-.14,point,0);
  if(word==='你好'){
   const p=pose('你',t,side),q=pose('好',t,side);
   return p.map((x,i)=>x+(q[i]-x)*smooth((t-.33)/.27))
  }
  if(word==='好'||word==='谢谢')return a(.63,.12,.78,.02,.37,1.17,fist,1,word==='谢谢'?dip:0);
  if(word==='再见')return a(.77+.07*wave,.36,.61,-.045,.15,.41*wave,flat,.85,0,.52);
  if(word==='不舒服')return a(.45,.15,.48,-.1,3.14,1.47,flat,.24);
  if(word==='喝水')return a(.46-.265*t,.15+.35*t,.59,.16,.94,-.33-.24*t,[.52,.52,.52,.52],.52);
  if(word==='吃饭')return a(.48-.25*t,.18+.27*t,.67,-.06,1.02,-.58,[.33,.33,.34,.36],.16,0,.03);
  return rest
 }
 function smooth(x){x=Math.max(0,Math.min(x,1));return x*x*(3-2*x)}
 let W=0,H=0;
 function draw(word,part){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(w!==W||h!==H){
   renderer.setSize(w,h,false);W=w;H=h;
   const height=Math.max(3.36,2.75*h/w),width=height*w/h;
   camera.left=-width/2;camera.right=width/2;camera.top=.235+height/2;camera.bottom=.235-height/2;camera.updateProjectionMatrix()
  }
  const weight=smooth(part/.17)*smooth((1-part)/.14);
  const t=Math.max(0,Math.min(1,(part-.17)/.69));
  head.rotation.z=weight*(word==='睡觉'?-.32:word==='谢谢'?.06:0);
  head.rotation.x=weight*(['谢谢','现在','对不起'].includes(word)?.17*Math.sin(Math.PI*t):
    word==='明白'?.095*(1-Math.cos(4*Math.PI*t)):word==='难过'?.12:word==='明天'?-.1*t:
    ['请问','多少钱','可以吗','几点'].includes(word)?-.09:.015);
  if(['可以吗','请问','多少钱','几点'].includes(word))head.rotation.z=.095*weight;
  head.rotation.y=weight*(word==='不知道'?.29*Math.sin(4*Math.PI*t):0);
  for(const eye of eyes)eye.scale.y=1-(word==='睡觉'?.92*weight:0);
  const sad=['不舒服','难过','对不起','求助'].includes(word);
  lip.scale.y=sad?-.8:1;lip.position.y=sad?-.43:0;
  lip.scale.x=['开心','我很好'].includes(word)?1+.26*weight:1;
  for(const side of [-1,1]){
   const v=pose(word,t,side).map((x,i)=>rest[i]+(x-rest[i])*weight);
   (side===-1?right:left)(new V(side*v[0],v[1],v[2]),v.slice(3,6),v.slice(6,10),...v.slice(10))
  }
  renderer.render(scene,camera)
 }
 return {draw,dispose(){
  const all=new Set();scene.traverse(a=>{if(a.geometry)all.add(a.geometry)});all.forEach(g=>g.dispose());
  Object.values(materials).forEach(m=>m.dispose());renderer.dispose()
 }}
}
