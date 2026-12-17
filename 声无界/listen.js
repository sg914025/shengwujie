// 张轩博 · 将本地 YAMNet 模型交给工作线程。主线程仅传递单声道采样。
const soundNames = {
 0:'说话声',1:'儿童说话声',2:'交谈声',3:'旁白',4:'咿呀声',5:'合成语音',6:'呼喊声',7:'喊声',9:'大喊声',10:'孩子喊叫声',11:'尖叫声',12:'耳语声',13:'笑声',14:'婴儿笑声',15:'咯咯笑声',19:'哭声',20:'婴儿哭声',23:'叹气声',24:'歌声',25:'合唱声',32:'哼唱声',35:'口哨声',36:'呼吸声',38:'鼾声',42:'咳嗽声',43:'清嗓声',44:'喷嚏声',45:'吸鼻声',46:'跑步声',48:'脚步声',49:'咀嚼声',57:'响指声',58:'拍手声',59:'心跳声',61:'欢呼声',62:'掌声',63:'交谈声',64:'人群声',65:'嘈杂人声',66:'嬉闹声',67:'动物声',68:'宠物声',69:'犬声',70:'狗叫声',72:'嚎叫声',76:'猫声',77:'猫呼噜声',78:'猫叫声',80:'猫叫声',106:'鸟声',107:'鸟鸣声',108:'啾鸣声',112:'乌鸦声',121:'虫鸣声',122:'蟋蟀声',123:'蚊子声',125:'嗡嗡声',127:'蛙声',132:'音乐声',133:'乐器声',135:'吉他声',136:'电吉他声',138:'木吉他声',147:'键盘乐器',148:'钢琴声',149:'电钢琴声',156:'打击乐',157:'架子鼓',159:'鼓声',186:'小提琴声',195:'铃声',196:'钟声',198:'自行车铃',200:'提示音',201:'风铃声',261:'歌曲',262:'背景音乐',277:'风声',278:'树叶声',279:'风噪声',280:'雷雨声',281:'雷声',282:'水声',283:'雨声',284:'雨滴声',285:'雨点敲击声',286:'溪流声',287:'瀑布声',288:'海洋声',289:'海浪声',290:'蒸汽声',292:'火焰声',294:'交通工具',295:'船声',301:'汽车声',302:'喇叭声',304:'汽车报警声',308:'汽车驶过',315:'公交车声',320:'摩托车声',321:'交通声',322:'轨道交通',323:'列车声',324:'列车汽笛',325:'列车鸣笛',328:'地铁声',329:'飞机声',337:'发动机声',348:'门声',349:'门铃声',350:'叮咚声',351:'推拉门声',352:'关门重响',353:'敲门声',354:'轻敲声',355:'吱呀声',358:'杯碟声',359:'餐具声',364:'水龙头',378:'打字声',380:'键盘声',382:'警报声',383:'电话声',384:'电话铃声',385:'来电铃声',389:'闹钟声',390:'警笛声',392:'蜂鸣声',394:'火警铃声',396:'哨声',400:'时钟声',401:'滴答声',402:'钟表滴答',406:'风扇声',407:'空调声',410:'相机声',412:'工具声',426:'烟花声',435:'玻璃声',436:'碰杯声',439:'溅水声',442:'水滴声',443:'倾倒声',450:'沸腾声',454:'沉闷撞击',460:'砰响',465:'弹跳声',469:'刮擦声',470:'摩擦声',473:'揉搓声',475:'哔声',476:'叮声',477:'叮声',481:'沙沙声',485:'咔嗒声',486:'咔哒声',487:'隆隆声',490:'低鸣声',494:'安静',495:'单频音',498:'音效',505:'混响',506:'回声',507:'噪声',508:'环境杂音',510:'电流声',514:'白噪声',515:'粉噪声',517:'振动声',518:'电视声',519:'广播声'
};
function inference(){
 let model;
 self.onmessage=async ({data})=>{
  try{
   if(data.info){
    await tf.setBackend('cpu');await tf.ready();
    model=await tf.loadGraphModel(tf.io.fromMemory(data.info));
    postMessage({ready:true});return;
   }
   const [ranked,vector]=tf.tidy(()=>{
    const out=model.predict(tf.tensor1d(data.audio));const y=out.find(o=>o.shape.at(-1)===521).mean(0);const feat=out.find(o=>o.shape.at(-1)===1024).mean(0);
    const v=y.dataSync();let k=-1;
    for(let i=0;i<v.length;i++){
     if(i>=500&&i<=504||i===520)continue;
     if(k<0||v[i]>v[k])k=i;
    }
    const ranked=Array.from(v,(score,index)=>({score,index})).filter(x=>x.index<500||x.index>504&&x.index!==520).sort((a,b)=>b.score-a.score).slice(0,10);
    return [ranked,Array.from(feat.div(tf.norm(feat).add(1e-9)).dataSync())]
   });
   postMessage({ranked,vector,frame:data.frame})
  }catch(e){postMessage({error:String(e)})}
 }
}
let loading,worker,types,locked=false,frame=0;
function loadAI(){
 if(loading)return loading;
 const mobileWorker=typeof sensorStart==='function';
 loading=Promise.all((mobileWorker?['weights']:['engine','weights']).map(name=>new Promise((ok,no)=>{
  const s=document.createElement('script');s.src='vendor/'+name+'.js';s.onload=ok;s.onerror=no;document.head.append(s)
 }))).then(()=>new Promise((resolve,reject)=>{
  const [m,l,s]=window.yamnetData;types=l;
  const bytes=atob(s),data=new Uint8Array(bytes.length);for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
  const url=URL.createObjectURL(new Blob([window.tfCode,'\n;(',inference.toString(),')()'],{type:'application/javascript'}));
  worker=new Worker(mobileWorker?'node_worker.js':url);window.yamnetData=window.tfCode=undefined;
  worker.onerror=reject;worker.onmessage=({data})=>{URL.revokeObjectURL(url);if(data.ready)resolve();else reject(data.error)};
  worker.postMessage({info:{modelTopology:m.modelTopology,weightSpecs:m.weightsManifest[0].weights,weightData:data.buffer}},[data.buffer])
 })).catch(err=>{loading=null;console.warn(err);throw err})
 return loading
}
// 用过零点估计基频，再核对这一频率能否解释绝大部分能量。
// 只有稳定纯音才显示频率，不把单音直接归因为某种设备。
function pureTone(input,rate){
 let first=0,last=0,count=0,energy=0;
 for(let j=1;j<input.length;j++){
  const v=input[j],p=input[j-1];energy+=v*v;
  if(p<=0&&v>0){
   const at=j-v/(v-p);if(!count)first=at;last=at;count++
  }
 }
 if(count<30||energy/input.length<.00001)return 0;
 const omega=2*Math.PI*(count-1)/(last-first);
 if(omega>=Math.PI*.95)return 0;
 let re=0,im=0;
 for(let j=0;j<input.length;j++){
  re+=input[j]*Math.cos(omega*j);im+=input[j]*Math.sin(omega*j)
 }
 return 2*(re*re+im*im)/(input.length*energy)>.965?Math.round(omega*rate/(2*Math.PI)):0
}
function recognize(samples,rate,done,learning=false){
 if(locked)return;
 // 分段检测可避免浏览器重采样或音频时钟微调造成的相位跳变。
 const tones=[];
 for(let i=0;i<8;i++){
  const val=pureTone(samples.subarray(i*samples.length/8,(i+1)*samples.length/8),rate);
  if(val)tones.push(val)
 }
 tones.sort((a,b)=>a-b);
 const median=tones[Math.floor(tones.length/2)];
 const hz=tones.filter(v=>Math.abs(v-median)<2).length>=6?median:0;
 
 locked=true;
 const batch=++frame,clip=new Float32Array(15600),ratio=rate/16000;
 for(let i=0;i<clip.length;i++){
  let sum=0;const a=Math.round(i*ratio),b=Math.max(a+1,Math.round((i+1)*ratio));
  for(let j=a;j<b;j++)sum+=samples[j]||0;
  clip[i]=sum/(b-a)
 }
 worker.onmessage=({data})=>{
  locked=false;if(data.error){done(null);return}
  if(batch!==frame)return;
  const {ranked,vector}=data;
  if(learning){done({vector});return}
  const top=ranked[0],i=top.index;data.score=top.score;
  const extra=ranked.filter(x=>x.index!==494&&x.score>=.18&&soundNames[x.index]).map(x=>({label:soundNames[x.index],score:x.score,color:colors[Math.floor(x.index/37)%6],icon:'AudioLines'}));
  const personal=nearestSound(vector);
  if(personal){done({...personal,extra});return}
  if(hz){done({label:'持续单音 '+hz+' Hz',icon:'AudioLines',color:colors[1],extra:[]});return}
  const guess=soundNames[i]||(i>=211&&i<277?'音乐声':types[i]);
  const name=data.score<.23?'声音不明确':data.score<.6&&i!==494?'疑似'+guess:guess;
  done({label:name,extra,score:data.score,icon:i<67?'Users':i<132?'Bird':i<277?'Music2':i<294?'Wind':i>=348&&i<355?'DoorOpen':'AudioLines',color:colors[Math.floor(i/37)%6]})
 };
 worker.onerror=()=>{locked=false;loading=null;done(null)};
 worker.postMessage({audio:clip,frame:batch},[clip.buffer])
}

// 优先用 AudioWorklet 汇集采样，兼容禁止从本地文件加载工作模块的浏览器。
let moduleReady;
async function sampler(ctx,onSamples){
 if(ctx.audioWorklet){
  try{
   if(!moduleReady){
    const src=`class SampleBus extends AudioWorkletProcessor {
      constructor(){super();this.block=new Float32Array(4096);this.offset=0}
      process(inputs){
       const data=inputs[0][0];if(!data)return true;
       for(let i=0;i<data.length;i++){
        this.block[this.offset++]=data[i];
        if(this.offset===this.block.length){this.port.postMessage(this.block);this.offset=0}
       }
       return true;
      }
     }
     registerProcessor('sample-bus',SampleBus);`;
    const url=URL.createObjectURL(new Blob([src],{type:'application/javascript'}));
    moduleReady=ctx.audioWorklet.addModule(url).finally(()=>URL.revokeObjectURL(url))
   }
   await moduleReady;
   const unit=new AudioWorkletNode(ctx,'sample-bus',{channelCount:1,channelCountMode:'explicit'});
   unit.port.onmessage=e=>onSamples(e.data);return unit
  }catch{}
 }
 const unit=ctx.createScriptProcessor(4096,1,1);
 unit.onaudioprocess=e=>onSamples(e.inputBuffer.getChannelData(0));return unit
}
