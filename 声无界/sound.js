// 张轩博 · 所有示例使用可复现的本地程序合成，时间和标记由场景脚本控制。
const colors=['#64eed0','#78c1ff','#c5a0ff','#ffbf73','#ff98ad','#a2d995'];
function cue(at,label,icon,c,x,y,flip,caption){
 return {at,label,icon,color:colors[c],x,y,flip,caption}
}
const scenes=[
 {id:'train',name:'雨夜列车',alt:'一位戴着耳机的乘客望向雨夜车窗外的海湾与城市灯光',len:36,events:[
 cue(0,'列车行驶声','TrainFront',2,51,58,true,'车轮有节奏地碾过铁轨'),
 cue(5,'窗外雨声','CloudRain',0,36,31,false,'雨滴轻轻敲打车窗，列车平稳行驶'),
 cue(12,'钢琴声','Piano',1,71,38,false,'耳机里响起轻柔的钢琴旋律'),
 cue(20,'远处雷声','CloudLightning',3,44,22,false,'远处传来低沉的雷声'),
 cue(26,'列车鸣笛','AudioLines',4,43,49,true,'一声长笛，划过雨夜'),
 cue(32,'到站提示音','Bell',5,76,18,false,'车厢内响起清脆的到站提示音')]},
 {id:'sea',name:'日落海岸',alt:'橘色落日映照着灯塔，海鸥飞过海浪',len:32,events:[
 cue(0,'海浪声','Waves',0,41,58,false,'海浪拍打岸边，潮水缓缓退去'),
 cue(5,'海鸥鸣叫','Bird',3,65,31,false,'海鸥从头顶掠过，叫了两声'),
 cue(10,'海风声','Wind',1,32,24,true,'一阵海风吹过'),
 cue(16,'轮船汽笛','AudioLines',4,64,45,false,'海面上传来悠长的汽笛声'),
 cue(22,'浪花声','Droplets',2,54,61,true,'一簇浪花溅上礁石'),
 cue(27,'海鸥鸣叫','Bird',3,49,29,false,'海鸥的叫声渐渐远去')]},
 {id:'forest',name:'林间清晨',alt:'明亮的晨光穿过树叶，照在林间的小溪上',len:30,events:[
 cue(0,'溪流声','Waves',0,56,60,true,'细小的水流绕过石块'),
 cue(4,'清脆鸟鸣','Bird',3,38,30,false,'林间传来清脆的鸟鸣'),
 cue(9,'树叶沙沙','TreePine',5,66,26,false,'风吹过树梢，树叶沙沙作响'),
 cue(14,'水滴声','Droplets',1,41,52,false,'几滴露水落进溪流'),
 cue(19,'脚步声','Footprints',2,57,58,true,'脚步轻轻踏过林间小径'),
 cue(25,'鸟鸣回响','Bird',3,40,25,false,'林间又响起一串短促的鸣叫')]},
 {id:'cafe',name:'街角咖啡馆',alt:'午后阳光落在咖啡杯、翻开的书和木桌上',len:34,events:[
 cue(0,'背景钢琴声','Piano',2,46,26,false,'店内播放着轻柔的钢琴曲'),
 cue(5,'进门铃声','BellRing',3,33,33,true,'一串清亮的铃声响起'),
 cue(10,'咖啡机蒸汽','Wind',0,77,45,false,'咖啡机发出嘶嘶的蒸汽声'),
 cue(16,'杯碟碰撞','Coffee',1,57,62,true,'瓷杯轻轻磕在碟子上'),
 cue(22,'翻书声','BookOpen',5,36,60,false,'书页沙沙地翻动'),
 cue(28,'脚步声','Footprints',4,57,46,true,'几步轻响，渐渐走远')]}
];
function synth(ctx,scene){
 const hz=24000,n=hz*scene.len,buf=ctx.createBuffer(1,n,hz),a=buf.getChannelData(0);
 let seed=93235;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const tau=Math.PI*2;
 function add(sec,d,fn){
  const base=Math.round(sec*hz),end=Math.min(n-base,Math.round(hz*d));
  for(let i=0;i<end;i++)a[base+i]+=fn(i/hz)*Math.min(1,i/60,(end-i)/220);
 }
 function noise(sec,d,v,f,env=()=>1,lo=0){
  let b=0,c=0,k=1-Math.exp(-tau*f/hz),h=1-Math.exp(-tau*lo/hz);
  add(sec,d,t=>{b+=k*(rand()*2-1-b);c+=h*(b-c);return v*(b-c)*env(t)})
 }
 function note(sec,f,v,decay=1.9,bell=false){
  add(sec,decay*3.6,t=>{
   const ph=t*tau*f;
   return v*Math.min(t*90,1)*Math.exp(-t/decay)*(Math.sin(ph)+.28*Math.sin(ph*1.002)+.34*Math.sin(ph*(bell?2.71:2.001))*Math.exp(-t*4)+.13*Math.sin(ph*3.01)*Math.exp(-t*6))
  })
 }
 function piano(s,count){
  const melody=[64,71,74,78,76,71,69,66,62,69,73,76,74,69,66,64,59,66,69,74,73,69,64,66,57,64,69,71,66,64,62,59];
  for(let i=0;i<count;i++){
   const t=s+i*.54,m=melody[i%32]-5;
   const f=440*2**((m-69)/12);
   note(t,f,.078+rand()*.045,1.04);
   if(i%4===0){note(t,f/2,.073,1.5);note(t+.08,f*.75,.034,1.2)}
   note(t+.27,f,.019,1.3)
  }
 }
 function bird(s,gull=false){
  for(let i=0;i<(gull?3:9);i++){
   const f=gull?860+rand()*120:1800+rand()*970,d=gull?.68:rand()*.16+.11;
   let p=0;
   add(s+i*(gull?1.1:.43)+rand()*.09,d,t=>{
    const u=t/d;p+=tau*f*(.8+.28*Math.sin(Math.PI*u)+.05*Math.sin(32*t))/hz;
    return (gull?.065:.055)*(Math.sin(p)+.21*Math.sin(2*p))*Math.sin(Math.PI*u)**1.3
   })
  }
 }
 function horn(s,f){
  for(let j of [1,1.26,1.5,2,3])add(s,3.8,t=>.064/j*Math.sin(tau*f*j*t*(1-.0015*t))*Math.min(1,t*4)*Math.exp(-Math.max(0,t-1.55)*2.4))
 }
 function steps(s){
  for(let i=0;i<7;i++){let t=s+i*.58;noise(t,.28,.58-i*.05,400,u=>Math.exp(-u*15));noise(t+.06,.19,.123-i*.012,3800,u=>Math.sin(u*16))}
 }
 const end=scene.len;
 if(scene.id==='train'){
  noise(0,end,.85,105,t=>.86+.12*Math.sin(t*2));noise(0,end,.16,750);
  for(let i=0;i<34;i++)for(let delta of [0,.19]){
   const s=i*.94+delta+.06;noise(s,.23,.49,510,t=>Math.exp(-19*t));note(s,74+delta*50,.086,.07)
  }
  noise(5,31,.128,9200,t=>Math.min(1,t*.8)*(.85+.13*Math.sin(t*1.8)),720);
  for(let i=0;i<1240;i++){let t=5+rand()*31;noise(t,.05,rand()*.23,1200+rand()*6500,u=>Math.exp(-95*u));if(i%8===0)note(t,650+rand()*1600,.024,.022)}
  piano(12,14);noise(20,5.7,2.3,74,t=>Math.exp(-.54*t)*(.7+.24*Math.sin(t*11)));noise(20,.6,.3,990,t=>Math.exp(-8*t));
  horn(26,223);[523,659,784,523].forEach((f,i)=>note(32+i*.45,f,.127,.57,true))
 }else if(scene.id==='sea'){
  noise(0,end,.76,320,t=>.45+.37*Math.cos(t*1.12));
  noise(0,end,.26,7000,t=>(.5+.45*Math.sin(t*1.12))**2,450);
  bird(5,true);bird(27,true);noise(10,6,.61,625,t=>Math.sin(t*.524));horn(16,125);
  noise(22,3.5,.45,4000,t=>Math.exp(-.85*t))
 }else if(scene.id==='forest'){
  noise(0,end,.17,5400);noise(0,end,.34,275);
  for(let i=0;i<1200;i++)note(rand()*end,430+rand()*1360,.011,.04);
  bird(4);bird(25);noise(9,5,.26,4200,t=>Math.sin(.628*t),1300);
  for(const i of [0,.75,1.12,2.63])add(14+i,.29,t=>.13*Math.sin(tau*t*(670+840*t))*Math.exp(-16*t));
  steps(19)
 }else{
  noise(0,end,.24,450);piano(0,58);
  [0,.18,.48,.86].forEach((d,i)=>note(5+d,[1100,1410,1840,1310][i],.075,.6,true));
  noise(10,4.4,.28,9600,t=>Math.min(1,t*5,(4.4-t)*2),1700);
  [0,.12,.69].forEach(d=>{note(16+d,1748,.084,.17,true);note(16+d,950,.06,.14)});
  for(let i=0;i<3;i++)noise(22+i*.83,.45,.22,6400,t=>Math.sin(6.98*t),1300);
  steps(28)
 }
 for(let i=0;i<n;i++)a[i]=Math.tanh(a[i]*1.27)*Math.min(1,(n-i)/hz*1.4);
 return buf;
}
