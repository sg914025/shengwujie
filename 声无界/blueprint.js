// 声无界 · 张轩博。户型及扫描预览共享同一套空间绘制方法。
const blueprint=(()=>{
 const T=THREE;
 function canvasTexture(n,paint){
  const c=document.createElement('canvas');c.width=c.height=n;paint(c.getContext('2d'),n);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
 }
 function panel(w,h,wall=false){
  const map=canvasTexture(512,(g,n)=>{
   const base=g.createLinearGradient(0,0,0,n);
   base.addColorStop(0,wall?'#0c5275':'#093550');base.addColorStop(1,wall?'#042644':'#06263f');
   g.fillStyle=base;g.fillRect(0,0,n,n);
   for(let i=0;i<=16;i++){
    g.strokeStyle=i%4===0?(wall?'#26cfffb3':'#2483aeab'):(wall?'#22cbff55':'#22a6ee35');
    g.lineWidth=i%4===0?2.6:1.5;
    g.beginPath();g.moveTo(32*i,0);g.lineTo(32*i,n);g.moveTo(0,32*i);g.lineTo(n,32*i);g.stroke()
   }
   for(let x=0;x<n;x+=64)for(let y=0;y<n;y+=64){
    g.fillStyle='#94f8ff';g.fillRect(x-2,y-2,4,4)
   }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/(wall?3.8:6),h/(wall?3.8:6));map.anisotropy=4;
  return new T.MeshBasicMaterial({map,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
 }
 function paths(parent,coords,color,opacity=1){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const line=new T.LineSegments(geo,new T.LineBasicMaterial({color,transparent:true,depthWrite:false,opacity,blending:T.AdditiveBlending}));
  parent.add(line);return line
 }
 function specks(parent,coords,color,size,alpha){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const p=new T.Points(geo,new T.PointsMaterial({color,size,sizeAttenuation:false,opacity:alpha,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  parent.add(p);return p
 }
 function frame(parent,w,d,y){
  const v=[];
  for(const k of [-1,1]){
   v.push(-w/2,y,k*d/2,w/2,y,k*d/2,k*w/2,y,-d/2,k*w/2,y,d/2);
  }
  paths(parent,v,0x36dfff,.88)
 }
 function field(scene,center,r,y){
  const group=new T.Group();scene.add(group);group.position.set(center.x,y,center.z);group.scale.setScalar(r/12);
  const fine=[],coarse=[],stars=[],waves=[],ticks=[];
  for(let i=-40;i<=40;i++){
   const u=i*.48,lines=i%4===0?coarse:fine;
   lines.push(u,0,-20,u,0,20,-20,0,u,20,0,u);
   for(let j=-32;j<=32;j+=2)stars.push(u,.003,j*.48)
  }
  paths(group,fine,0x116ba4,.14);paths(group,coarse,0x1c94c9,.2);specks(group,stars,0x2be0ff,1.45,.36);
  for(let i=0;i<240;i++){
   const a=i*Math.PI/120,b=a+.014;
   const from=i%10===0?6.37:6.51;
   ticks.push(6.6*Math.cos(a),.014,6.6*Math.sin(a),from*Math.cos(a),.014,from*Math.sin(a));
   if(i%60<47)ticks.push(6.69*Math.cos(a),.014,6.69*Math.sin(a),6.69*Math.cos(b),.014,6.69*Math.sin(b))
  }
  paths(group,ticks,0x169bcb,.58);
  for(let i=0;i<380;i++)for(let j=0;j<20;j++){
   const a=i*.01655,t=j*.136,rad=7.15+t+Math.sin(a*6+t*.8)*.52;
   const h=.23+Math.pow(.5+.5*Math.sin(a*5+t*.51),2)*1.05+.43*Math.cos(a*11+t);
   waves.push(Math.cos(a)*rad,h,Math.sin(a)*rad)
  }
  specks(group,waves,0x00bfff,1.32,.43);
  const light=canvasTexture(128,(g,n)=>{
   const q=g.createRadialGradient(64,64,0,64,64,64);
   for(const [t,a] of [[0,1],[.06,1],[.13,.66],[.28,.22],[.58,.05],[1,0]])q.addColorStop(t,'rgba(255,255,255,'+a+')');
   g.fillStyle=q;g.fillRect(0,0,n,n)
  });
  function star(parent,x,y,z,c,s){
   const dot=new T.Sprite(new T.SpriteMaterial({map:light,color:c,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
   dot.position.set(x,y,z);dot.scale.setScalar(s);parent.add(dot)
  }
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4;star(group,6.68*Math.cos(a),.05,6.68*Math.sin(a),0x13caff,.88)
  }
  const ping=new T.Group();scene.add(ping);ping.visible=false;
  // 只标出当前声源所在区域，不暗示设备间的实测路径。
  const v=[];
  for(let i=0;i<2;i++){
   const arc=new T.QuadraticBezierCurve3(new T.Vector3(-1.28,.12,0),new T.Vector3(0,2.32-i*.59,-.28),new T.Vector3(1.28,.12,0));
   const pts=arc.getPoints(60);pts.slice(1).forEach((p,k)=>v.push(...pts[k].toArray(),...p.toArray()));
   const tube=new T.Mesh(new T.TubeGeometry(arc,56,i?.009:.018,5,false),new T.MeshBasicMaterial({color:0xff991e,transparent:true,opacity:i?.58:.94,blending:T.AdditiveBlending,depthWrite:false}));
   ping.add(tube)
  }
  paths(ping,v,0xffbe4e,.95);
  for(const x of [-1.28,1.28]){star(ping,x,.12,0,0xff8314,1.55);star(ping,x,.12,0,0xffffb1,.68)}
  star(ping,0,1.22,-.14,0xff941d,1.4);
  // 和房间标签同层，避免门扇遮住声源光点。
  ping.children.forEach(o=>{o.renderOrder=5;o.material.depthTest=false});
  return (point,angle,scale,flat)=>{
   ping.visible=!!point&&!flat;
   if(ping.visible){ping.position.copy(point);ping.rotation.y=angle;ping.scale.setScalar(scale)}
  }
 }
 function dispose(scene){
  const trash=new Set();
  scene.traverse(o=>{if(o.geometry)trash.add(o.geometry);
   for(const m of [].concat(o.material||[])){trash.add(m);if(m.map)trash.add(m.map)}
  });trash.forEach(x=>x.dispose())
 }
 return {panel,paths,specks,frame,field,dispose}
})();
