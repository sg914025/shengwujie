// 声无界 · 词条与本机视觉识别 · 张轩博
// 练习词表。动作说明、动画和识别共用相同词条，规则只输出候选。
const signWords={
 '你好':'先用食指指向对方，再收起四指，竖起拇指。',
 '谢谢':'握拳竖拇指，向前屈伸两次。',
 '再见':'张开手掌朝向对方，左右挥动。',
 '我':'伸出食指，指向自己胸口。',
 '你':'用食指指向对方，手腕稍微侧转。',
 '好':'握拳，拇指向上竖起，保持不动。',
 '我爱你':'伸出拇指、食指和小指，掌心向外。国际通用手势。',
 '吃饭':'手指并拢微屈，向嘴边做送饭动作。',
 '喝水':'手指弯成握杯状，送到嘴边轻轻上抬。',
 '睡觉':'双手合在脸颊旁，头向手掌微倾。',
 '开心':'双手微屈放在两颊旁，轻轻晃动并微笑。',
 '不舒服':'手掌贴近上胸口，配合不适的表情。',
 '不知道':'双手在胸前摊开，掌心向下左右摆动，轻轻摇头。',
 '一':'食指向上伸直。','二':'伸直食指和中指。','三':'伸出拇指、食指和中指。',
 '四':'拇指收进掌心，其余四指向上。','五':'五指张开，掌心向前。',
 '六':'伸出拇指和小指。','七':'拇指、食指、中指的指尖捏在一起。',
 '八':'拇指和食指张开，形成直角。','九':'食指弯成钩状，其余手指握起。',
 '十':'双手各伸食指，在胸前交叉成十字。'
};
const signNumbers='一二三四五六七八九十';
const signForms={'您好':'你好','感谢':'谢谢','拜拜':'再见','再会':'再见','吃':'吃饭','睡':'睡觉','您':'你',
 '高兴':'开心','睡眠':'睡觉','再见了':'再见','1':'一','2':'二','3':'三','4':'四','5':'五','6':'六','7':'七','8':'八','9':'九','10':'十'};
const signKeys=[...Object.keys(signWords),...Object.keys(signForms)].sort((a,b)=>b.length-a.length);
function signParse(raw){
 const list=[],missing=[];
 for(const part of raw.trim().split(/[，。！？、,.!？?；;\s]+/u)){
  let pos=0;
  while(pos<part.length){
   const key=signKeys.find(k=>part.startsWith(k,pos));
   if(key){list.push(signForms[key]||key);pos+=key.length}
   else{const char=String.fromCodePoint(part.codePointAt(pos));missing.push(char);pos+=char.length}
  }
 }
 return {list,missing:missing.join('')}
}
// 数字人专用练习动作。与相机分类器分开，避免把能演示的动作误报为可识别。
const signingGuide={...signWords,
 '请问':'并指靠近下巴，手掌轻轻向前送出。',
 '多少钱':'一手摊开，另一手做捏硬币的动作，轻晃两下。',
 '可以吗':'手心向上，轻轻抬起手掌，带询问的表情。',
 '对不起':'并指靠近额头，向外下方挥出，轻轻低头。',
 '明白':'拇指和食指相捏，向前点两下，配合点头。',
 '求助':'手掌朝前，五指分开，向前挥动两次。',
 '我很好':'拇指竖起，轻晃两下，面带微笑。',
 '难过':'并指从眼角向下划，配合低落的表情。',
 '现在':'掌心朝下，在身前轻按一下。',
 '明天':'掌心向下，手向前上方移动。',
 '几点':'指尖靠近另一只手的手腕，再伸食指询问。',
 '回家':'掌心向下，在身前向胸口收回。',
 '上班':'掌心朝下向前推，再比出数字八。',
 '厕所':'拇指和小指伸出，掌心朝上，轻轻晃动。'
};
const speechForms={...signForms,'谢谢您':'谢谢','谢谢你':'谢谢','多谢':'谢谢','非常感谢':'谢谢',
 '谢谢啦':'谢谢','谢谢了':'谢谢','您好啊':'你好','你好呀':'你好','你好啊':'你好','好的':'好','好啊':'好',
 '我很好啊':'我很好','很高兴':'开心','很开心':'开心','伤心':'难过','很难过':'难过',
 '抱歉':'对不起','对不住':'对不起','很抱歉':'对不起','明白了':'明白','知道了':'明白',
 '洗手间':'厕所','卫生间':'厕所','可不可以':'可以吗','行吗':'可以吗','多少钱啊':'多少钱',
 '几点了':'几点','喝点水':'喝水','吃个饭':'吃饭','睡了':'睡觉',
 '我需要帮助':'求助','请帮帮我':'求助','帮帮我':'求助','不太舒服':'不舒服','有点不舒服':'不舒服'};
// 只为完整的短语应用意译。禁止把“没关系”“不好”等拆成肯定动作。
const voiceKeys=[...new Set([...Object.keys(signingGuide),...Object.keys(speechForms)])]
 .filter(k=>!signNumbers.includes(k)&&!/^\d+$/.test(k)&&!['吃','睡'].includes(k)).sort((a,b)=>b.length-a.length);
function voiceSignPlan(raw){
 const steps=[];
 for(const match of raw.matchAll(/[^，。！？、,!？?；;\n]+/gu)){
  const part=match[0].trim(),str=part.replace(/\s+/gu,'');
  if(!str)continue;
  const start=match.index+match[0].indexOf(part),offset=[];
  for(let i=0;i<part.length;i++)if(!/\s/u.test(part[i]))offset.push(start+i);
  offset.push(start+part.length);
  const add=(i,j,word='')=>{
   const prev=steps.at(-1),from=offset[i],to=offset[j];
   if(!word&&prev&&!prev.word&&prev.to===from){prev.to=to;prev.text=raw.slice(prev.from,to)}
   else steps.push({word,from,to,text:raw.slice(from,to)})
  };
  if(/^(?:[一二三四五六七八九十]|10|[1-9])$/.test(str)){add(0,str.length,signForms[str]||str);continue}
  const guarded=str.replace(/对不起|对不住|可不可以|不太舒服|不舒服|不知道/g,'');
  if(/[不别没勿无未莫]|禁止|严禁|除非|如果|假如|否则|并非|拒绝|是否|千万|万一|只要|幸好|正好|爱好|最好|好[像吃看久奇好几处多玩事坏]|你们|我们|咱们/.test(guarded)){
   add(0,str.length);continue
  }
  for(let i=0;i<str.length;){
   const key=voiceKeys.find(k=>str.startsWith(k,i)&&
    !(k==='好'&&str.length>1)&&!(k==='你好'&&/^你好[多大小高厉漂可帅美慢快棒强]/.test(str.slice(i))));
   const j=i+(key?.length||String.fromCodePoint(str.codePointAt(i)).length);
   if(key)add(i,j,speechForms[key]||key);
   else add(i,j);
   i=j
  }
 }
 return steps
}
const signDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z||0)-(b.z||0));
const signXY=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function signMeasure(p){
 const d=(i,j)=>signDistance(p[i],p[j]),scale=Math.max(d(0,9),d(5,17),.001);
 const line=(a,b,c)=>d(a,c)/Math.max(.001,d(a,b)+d(b,c));
 const raised=[5,9,13,17].map(i=>line(i,i+1,i+3)>.88&&d(0,i+3)>1.16*d(0,i+1));
 const thumb=line(1,3,4)>.90&&d(4,5)>.58*scale&&d(4,9)>.81*scale;
 const pattern=raised.map(Number).join('');
 return {p,scale,pattern,thumb,up:p[4].y<p[5].y-.16*scale,
   bend:line(1,3,4),thumbReach:d(4,5)/scale,
   pinched:d(4,8)<.4*scale&&d(4,12)<.46*scale,
   hook:line(5,6,8)<.89&&p[6].y<p[5].y-.18*scale&&d(6,0)>d(10,0)*1.04,
   spread:d(8,20)/scale,center:p[9]}
}
function signDigit(h,h2){
 const {pattern:s,thumb:t,p,scale}=h;
 if(h2&&s==='1000'&&h2.pattern==='1000'){
  const a=p[8],b=h2.p[8],u=p[5],v=h2.p[5];
  const dot=(a.x-u.x)*(b.x-v.x)+(a.y-u.y)*(b.y-v.y);
  if(signXY(a,b)<1.1*scale&&Math.abs(dot)<.55*signXY(a,u)*signXY(b,v))return '十'
  return ''
 }
 if(h.pinched&&!s.endsWith('1'))return '七';
 if(s==='0000'&&h.hook)return '九';
 return ({'1000':t?'八':'一','1100':t?'三':'二','1111':t?'五':'四','0001':t?'六':''})[s]||''
}
function signSwings(series,threshold){
 let count=0,dir=0,p=series[0];
 for(const v of series){
  if(!dir&&Math.abs(v-p)>threshold){dir=Math.sign(v-p);count++;p=v}
  else if((v-p)*dir>0)p=v;
  else if((p-v)*dir>threshold){dir*=-1;count++;p=v}
 }
 return count
}

// 连续识别。缓存未完成的词，避免“你→你好”和“好→谢谢”被重复读出。
class SignStream{
 constructor(){this.reset()}
 reset(){this.lock='';this.blank=null;this.pending=null;this.unknown=null;this.gap=false}
 step({word,progress},present,now){
  const out=[];
  const emit=w=>{out.push(w);this.lock=w;this.pending=null;this.gap=false};
  if(this.pending&&now>=this.pending.due&&!(present&&word&&word!==this.pending.word))emit(this.pending.word);
  if(!present||!word){
   this.blank??=now;
   if(now-this.blank>=(present?500:290)&&this.lock!=='待确认'||!present&&now-this.blank>=290){
    if(this.pending)emit(this.pending.word);
    this.lock='';this.gap=true
   }
   if(present){
    this.unknown??=now;
    if(now-this.unknown>1150&&!this.lock){emit('待确认');this.unknown=Infinity}
   }else this.unknown=null;
   return {out,breakHere:!present&&now-this.blank>=1350}
  }
  this.unknown=this.blank=null;
  if(progress===1&&word!==this.lock){
   if(this.pending&&this.pending.word!==word){
    if(!(this.pending.word==='你'&&word==='你好'||this.pending.word==='好'&&word==='谢谢'))emit(this.pending.word);
    this.pending=null
   }
   if(!(this.lock==='谢谢'&&word==='好'||this.lock==='你好'&&word==='好')){
    if(word==='你'||word==='好')this.pending??={word,due:now+360};
    else emit(word)
   }
  }
  return {out,breakHere:false}
 }
}
// 个人手语使用掌宽归一的手部轨迹，按肩线校正位置。仅保留稀疏向量。
function gestureVector(frame){
 if(!frame.hands.length)return null;
 const hands=frame.hands.map(signMeasure).sort((a,b)=>a.center.x-b.center.x),v=[hands.length];
 const pose=frame.pose,w=pose?Math.max(.16,signXY(pose[11],pose[12])):.42;
 const x=pose?(pose[11].x+pose[12].x)/2:.5,y=pose?(pose[11].y+pose[12].y)/2:frame.ratio*.58;
 for(const {p,scale,center:c} of hands){
  v.push((c.x-x)/w,(c.y-y)/w);
  for(const i of [0,4,6,8,12,16,20])v.push((p[i].x-c.x)/scale,(p[i].y-c.y)/scale,(p[i].z-c.z)/scale);
 }
 return v.map(x=>Math.round(x*100)/100)
}
function gestureCost(a,b){
 if(a[0]!==b[0])return 1.8;
 let cost=0;
 for(let j=1;j<a.length;j+=23){
  let shape=0;for(let i=j+2;i<j+23;i++)shape+=(a[i]-b[i])**2;
  cost+=Math.sqrt(shape/21)+.32*Math.hypot(a[j]-b[j],a[j+1]-b[j+1])
 }
 return cost/a[0]
}
function gestureDTW(a,b){
 // 局部时间对齐，允许两次动作快慢不同
 let row=new Float64Array(b.length+1).fill(Infinity);row[0]=0;
 for(let i=1;i<=a.length;i++){
  const next=new Float64Array(b.length+1).fill(Infinity);
  for(let j=1;j<=b.length;j++){
   if(Math.abs(i/a.length-j/b.length)>.38)continue;
   const d=gestureCost(a[i-1],b[j-1]);
   next[j]=Math.min(row[j-1]+2*d,row[j]+d+.035,next[j-1]+d+.035)
  }
  row=next
 }
 return row[b.length]/(a.length+b.length)
}
function gestureMatch(bank,clip){
 if(clip.length<4)return '';
 const ranked=bank.map(entry=>{
  const distances=entry.samples.map(s=>gestureDTW(s,clip)).sort((a,b)=>a-b);
  return {entry,score:.65*distances[0]+.35*distances[1]}
 }).sort((a,b)=>a.score-b.score);
 const best=ranked[0];
 if(!best||best.score>best.entry.limit||ranked[1]&&ranked[1].score-best.score<.045)return '';
 return best.entry.text
}
function loadSigns(){
 try{
  const items=JSON.parse(localStorage.getItem('swj-gesture-1'));
  if(Array.isArray(items))return items.filter(e=>typeof e?.text==='string'&&e.text.length<=40&&
    Number.isFinite(e.limit)&&e.limit>0&&e.limit<=.34&&Array.isArray(e.samples)&&e.samples.length===2&&
    e.samples.every(s=>Array.isArray(s)&&s.length>=4&&s.length<=48&&s.every(v=>Array.isArray(v)&&
     (v[0]===1||v[0]===2)&&v.length===1+23*v[0]&&v.every(Number.isFinite)))).slice(0,40)
 }catch{}
 return []
}
function phraseText(parts){
 let s='';
 for(const w of parts){
  if(w==='。'){if(s&&!/[，。！？!?]$/.test(s))s+='。';continue}
  if(s&&!/[，。！？!?]$/.test(s)&&(/(你好|再见|谢谢|我爱你)$/.test(s)||['你好','谢谢','再见'].includes(w)))s+='，';
  s+=w==='待确认'?'〔待确认〕':w
 }
 return s
}
class SignSequence {
 constructor(){this.clear()}
 clear(){this.frames=[];this.last='';this.start=0;this.since=0;this.n=0;this.miss=false}
 update(hands,pose,now,numbers,face){
  if(!hands.length){if(now-this.since>290)this.clear();return {word:'',progress:0}}
  if(now-this.since>380)this.clear();
  this.since=now;
  const [h,k]=hands.map(signMeasure).sort((a,b)=>b.scale-a.scale);
  const f={now,h,k};
  this.frames.push(f);this.frames=this.frames.filter(v=>v.now>now-1750);
  const word=numbers?signDigit(h,k):this.daily(h,k,pose,face);
  f.word=word;
  // 单帧跳变暂缓确认。下一帧仍不同则切换，不给抖动帧累计稳定时间。
  if(word!==this.last&&this.last&&this.n>=2&&!this.miss&&now-this.frames.at(-2).now<155){
   this.miss=true;this.start+=now-this.frames.at(-2).now;
   return {word:'',progress:0}
  }
  if(word!==this.last){this.last=word;this.start=now;this.n=0}
  this.miss=false;this.n++;
  const hold=['谢谢','你好','再见','不知道'].includes(word)?125:word==='好'||word==='你'?650:350;
  const progress=word?Math.min(1,(now-this.start)/hold,this.n/3):0;
  return {word,progress}
 }
 daily(h,k,pose,face){
  const {p,pattern:s,scale:r,thumb:t,center:m}=h,frames=this.frames;
  const open=s==='1111',twoOpen=open&&k&&k.pattern==='1111';
  const motion=frames.filter(f=>f.h.pattern==='1111'&&!!f.k===!!k&&(!k||f.k.pattern==='1111'))
   .map(f=>k?Math.min(f.h.center.x,f.k.center.x):f.h.center.x);
  if(pose&&[9,10,11,12].every(i=>pose[i]?.visibility>.42)){
   const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
   const mouth=mid(pose[9],pose[10]),chest=mid(pose[11],pose[12]),w=signXY(pose[11],pose[12]);
   chest.y+=.18*w;
   const near=signXY(m,mouth)<.38*w;
   if(k&&near&&face?.smile&&signXY(k.center,mouth)<.42*w&&
      (m.x-mouth.x)*(k.center.x-mouth.x)<0&&signXY(m,k.center)>.3*w)return '开心';
   if(k&&near&&signXY(k.center,mouth)<.48*w&&signXY(m,k.center)<.29*w&&Math.abs(m.x-mouth.x)>.07*w&&
      signXY(p[12],k.p[12])<.33*w&&(!face||face.closed||Math.abs(pose[2].y-pose[5].y)>.032*w))return '睡觉';
   if(!k&&signXY(p[8],chest)<.3*w&&s==='1000'&&p[8].z>p[5].z-.12*r)return '我';
   if(!k&&open&&signXY(m,chest)<.25*w&&Math.abs(p[9].x-p[0].x)>.45*r&&h.spread<1.05)return '不舒服';
   if(!k&&near){
    if((h.pinched||h.spread<.75)&&signXY(p[12],mouth)<.24*w&&signXY(p[12],mouth)<signXY(m,mouth))return '吃饭';
    if(!open&&s!=='1000'&&h.thumbReach>.38&&!h.pinched&&signXY(p[4],mouth)<.26*w)return '喝水'
   }
  }
  if(twoOpen&&signSwings(motion,r*.37)>=2)return '不知道';
  if(k)return '';
  if(s==='1001'&&t)return '我爱你';
  if(open&&signSwings(motion,.63*r)>=2)return '再见';
  if(s==='1000'&&!t)return '你';
  if(s==='0000'){
   const fist=frames.filter(v=>!v.k&&v.h.pattern==='0000');
   const raised=fist.some(f=>f.h.up&&f.h.thumb);
   const dips=signSwings(fist.map(f=>f.h.bend),.075)>=4||signSwings(fist.map(f=>f.h.thumbReach),.2)>=4;
   if(raised&&dips)return '谢谢';
   if(t&&h.up){
    if(frames.filter(f=>f.word==='你'&&(f.now??0)>=(frames.at(-1).now??0)-1050).length>=2)return '你好';
    return '好'
   }
  }
  return ''
 }
}
async function signLoad(signal){
 const {FilesetResolver,HandLandmarker,PoseLandmarker,FaceLandmarker}=await import('./vendor/vision_bundle.js');
 const files=await FilesetResolver.forVisionTasks('vendor');
 const create=(model,name,extra={})=>model.createFromOptions(files,{
  baseOptions:{modelAssetPath:'vendor/'+name+'.task',delegate:'CPU'},runningMode:'VIDEO',...extra});
 if(signal.aborted)return;
 const hand=await create(HandLandmarker,'hand',{numHands:2,minHandDetectionConfidence:.55,minTrackingConfidence:.55});
 let body,faceModel;
 const close=()=>{hand.close();body?.close();faceModel?.close()};
 try{
  if(!signal.aborted)body=await create(PoseLandmarker,'pose',{numPoses:1});
  if(!signal.aborted)faceModel=await create(FaceLandmarker,'face',{numFaces:1,outputFaceBlendshapes:true});
  if(signal.aborted){close();return}
 }catch(err){close();throw err}
 let pose=null,at=-Infinity,face=null,lastFace=-Infinity;
 return {
  read(video,now,numbers){
   const hands=hand.detectForVideo(video,now).landmarks;
   if(numbers||!hands.length){pose=face=null;at=lastFace=-Infinity}
   else if(now-at>245){
    const joints=body.detectForVideo(video,now).landmarks[0];at=now;
    pose=joints&&[0,9,10,11,12].every(i=>joints[i].visibility>.55)&&
     joints[0].y<joints[11].y&&joints[0].y<joints[12].y&&signXY(joints[11],joints[12])>.13?joints:null
   }
   if(!pose||hands.length<2)face=null;
   else if(now-lastFace>215){
    lastFace=now;
    const parts=faceModel.detectForVideo(video,now).faceBlendshapes[0]?.categories;
    const value=name=>parts.find(s=>s.categoryName===name)?.score||0;
    face=parts?{smile:value('mouthSmileLeft')+value('mouthSmileRight')>.68,
     closed:value('eyeBlinkLeft')+value('eyeBlinkRight')>1.04}:null
   }
   const ratio=(video.videoHeight||video.height)/(video.videoWidth||video.width);
   const adjust=p=>({...p,y:p.y*ratio});
   return {hands:hands.map(points=>points.map(adjust)),pose:pose?.map(adjust),face,ratio}
  },
  close
 }
}
function signDraw(canvas,view,frame,mirror){
 const {hands,pose,ratio}=frame,w=view.clientWidth,h=view.clientHeight;
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const ctx=canvas.getContext('2d'),scale=Math.max(w,h/ratio);
 ctx.clearRect(0,0,w,h);
 const x=p=>w/2+(p.x-.5)*scale*(mirror?-1:1),y=p=>h/2+(p.y-ratio/2)*scale;
 function connect(points,chains,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';
  for(const chain of chains){
   ctx.beginPath();
   for(const i of chain){const p=points[i];if(points===pose&&p.visibility<.48)break;ctx.lineTo(x(p),y(p))}
   ctx.stroke()
  }
 }
 if(pose)connect(pose,[[11,12],[11,13,15],[12,14,16]],'#c5e8ff88',2);
 hands.forEach((points,i)=>{
  connect(points,[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]],i?'#ffd392':'#5bffce',2.5);
  for(const p of points){ctx.beginPath();ctx.arc(x(p),y(p),3.1,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#163443';ctx.lineWidth=1;ctx.stroke()}
 })
}

// 张轩博 · 同一段视频使用同一个肩线中心，避免逐帧裁剪引入假动作。
function cslMotion(frames){
 let moving=0,count=0,light=0;
 for(let i=5;i<frames.length;i++){
  const cur=frames[i],prev=frames[i-5];
  for(let j=0;j<cur.length;j+=111){
   light+=cur[j];count++;if(Math.abs(cur[j]-prev[j])>=9)moving++
  }
 }
 if(!count||light/count<13)return '画面过暗，请调整光线后重试。';
 if(moving/count<.01)return '没有检测到明显动作，请完整做一遍手语。';
 return ''
}
async function cslBox(stills,signal){
 const {FilesetResolver,PoseLandmarker,HandLandmarker}=await import('./vendor/vision_bundle.js');
 const files=await FilesetResolver.forVisionTasks('vendor');
 const create=(model,name,extra)=>model.createFromOptions(files,{baseOptions:{modelAssetPath:'vendor/'+name+'.task',delegate:'CPU'},runningMode:'IMAGE',...extra});
 const {width:w,height:h}=stills[0],side=Math.min(w,h);
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d'),widths=[],tips=[];
 let pose,hand;
 const check=()=>{if(signal.aborted)throw Error('已取消')};
 try{
  check();pose=await create(PoseLandmarker,'pose',{numPoses:1});check();
  hand=await create(HandLandmarker,'hand',{numHands:2,minHandDetectionConfidence:.38});
  for(const k of [.09,.28,.47,.66,.85]){
   check();const frame=stills[Math.floor(stills.length*k)];
   ctx.putImageData(frame,0,0);
   const joints=pose.detect(c).landmarks[0];
   if(joints&&[0,11,12].every(i=>joints[i].visibility>.5)&&joints[0].y<Math.min(joints[11].y,joints[12].y)){
    const a=joints[11],b=joints[12];

    widths.push(Math.hypot((a.x-b.x)*w,(a.y-b.y)*h))
   }
   for(const p of hand.detect(c).landmarks)for(const pt of p)tips.push([pt.x*w,pt.y*h]);
   await new Promise(r=>setTimeout(r,0))
  }
 }finally{pose?.close();hand?.close()}
 check();
 if(widths.length<2)throw Error('上半身不够清楚，请把头部和双肩完整放入镜头。');
 if(!tips.length)throw Error('没有看清手部动作。请把手举到胸前，避开逆光和遮挡。');
 const mid=a=>a.sort((a,b)=>a-b)[a.length>>1],span=mid(widths);
 if(span<side*.14)throw Error('人物太远，请靠近相机。');
 const outside=tips.filter(([x,y])=>x<3||x>w-3||y<3||y>h-3);
 if(outside.length>tips.length*.22)throw Error('手部经常超出识别区域，请退后一步再试。');
}
async function prepareCsl(stills,signal,auto){
 if(auto)await cslBox(stills,signal);
 const rgb=[];
 for(let f=0;f<stills.length;f++){
  if(signal.aborted)throw Error('已取消');
  const data=stills[f].data,raw=new Uint8Array(224*224*3);
  for(let i=0,j=0;i<data.length;i+=4){raw[j++]=data[i];raw[j++]=data[i+1];raw[j++]=data[i+2]}
  rgb.push(raw);stills[f]=null;
  if(f%10===0)await new Promise(r=>setTimeout(r,0))
 }
 const reason=cslMotion(rgb);if(reason)throw Error(reason);
 return rgb
}
// CTC 前缀束搜索。相同词紧邻时合并，中间有空白才允许重复。
function cslDecode({rows,dict}){
 const plus=(a,b)=>a===-Infinity?b:b===-Infinity?a:Math.max(a,b)+Math.log1p(Math.exp(-Math.abs(a-b)));
 let beam=[{key:'',last:0,blank:0,sign:-Infinity,total:0}],peak=-Infinity;
 for(const row of rows){
  const next=new Map();
  const put=(key,last,blank,sign)=>{
   let item=next.get(key);
   if(!item){item={key,last,blank:-Infinity,sign:-Infinity};next.set(key,item)}
   item.blank=plus(item.blank,blank);item.sign=plus(item.sign,sign);item.total=plus(item.blank,item.sign)
  };
  peak=Math.max(peak,row[2]);
  for(const item of beam){
   put(item.key,item.last,item.total+row[0],-Infinity);
   for(let j=1;j<row.length;j+=2){
    const cls=row[j],score=row[j+1],repeat=cls===item.last;
    if(repeat)put(item.key,item.last,-Infinity,item.sign+score);
    put(item.key+','+cls,cls,-Infinity,(repeat?item.blank:item.total)+score-Math.LN2)
   }
  }
  beam=[...next.values()].sort((a,b)=>b.total-a.total).slice(0,12)
 }
 if(!beam[0].key||Math.exp(peak)<.14)return {choices:[],note:'未得到稳定候选。请缩短句子或使用连续收词。'};
 const choices=beam.slice(0,3).filter(b=>b.key).map(b=>b.key.slice(1).split(',').map(c=>dict[c]));
 return {choices,note:beam[0].total-beam[1].total<.65?'多个候选接近，请重点核对。':'模型候选，请核对词序与含义。'}
}
let nativeSentenceId=0;
