// 声无界 · 张轩博
const localService=location.hostname==='127.0.0.1'&&location.port==='18763';
const waitMs=n=>new Promise(resolve=>setTimeout(resolve,n));
const readStore=(k,d=[])=>{try{return JSON.parse(localStorage.getItem('sw2-'+k))??d}catch{return d}};
const storeData=(k,data)=>localStorage.setItem('sw2-'+k,JSON.stringify(data));
const pad=n=>String(n).padStart(2,'0');
function dateKey(t){const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
async function api(method,body,extra={},signal){
 if(!localService)throw Error('请按项目说明启动本机服务，再打开完整版。');
 const r=await fetch('/api/'+method,{method:'POST',headers:{'X-Sound-Web':'2',...extra},body,signal});
 if(!r.ok)throw Error((await r.json()).error||'操作失败');return r
}
const jsonApi=async(k,data)=> (await api(k,JSON.stringify(data))).json();
const db=(x)=>Math.max(-96,Math.round(20*Math.log10(x||.000001)));
const rms=a=>Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
function toMono(array,hz){
 const out=new Float32Array(Math.round(array.length*16000/hz));
 for(let i=0;i<out.length;i++)out[i]=array[Math.floor(i*hz/16000)]||0;
 return out
}
let library=Vue.reactive(readStore('voices')),liveInput,reader,channelMeters=[],splitter,recordRun=0,replyRun=0;
const cosine=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
function nearestSound(v){
 const sorted=library.map(e=>({label:e.name,score:Math.max(...e.samples.map(p=>cosine(p,v)))})).sort((a,b)=>b.score-a.score);
 const first=sorted[0];
 if(first&&first.score>=.87&&first.score-(sorted[1]?.score||0)>.025)return {...first,score:Math.min(1,first.score),personal:true,icon:'Fingerprint',color:colors[3]}
}
async function analyzeChunk(input,learning=false){
 await loadAI();while(locked)await waitMs(32);
 return new Promise((resolve,reject)=>{
  let timeout=setTimeout(()=>reject(Error('识别超时，请重试')),12000);
  recognize(input,16000,r=>{clearTimeout(timeout);r?resolve(r):reject(Error('未提取到特征'))},learning)
 })
}
function stopInput(){
 recordRun++;
 liveInput?.getTracks().forEach(t=>t.stop());liveInput=null;
 if(reader){reader.unit.port?.close();reader.unit.disconnect();reader.node.disconnect();reader.gain.disconnect();reader=null}
}
async function capture(handler){
 const id=++recordRun;
 await getContext().resume();
 if(id!==recordRun)return false;
 const s=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,autoGainControl:false,noiseSuppression:false}});
 if(id!==recordRun){s.getTracks().forEach(t=>t.stop());return false}
 liveInput=s;
 const node=context.createMediaStreamSource(s),gain=context.createGain(),unit=await sampler(context,a=>{if(recordRun===id)handler(new Float32Array(a))});
 if(id!==recordRun){unit.port?.close();unit.disconnect();node.disconnect();return false}
 gain.gain.value=0;node.connect(unit);unit.connect(gain);gain.connect(context.destination);
 reader={node,unit,gain};return true
}
function combine(parts){
 const v=new Float32Array(parts.reduce((s,p)=>s+p.length,0));let off=0;
 for(const p of parts){v.set(p,off);off+=p.length}
 return toMono(v,context.sampleRate)
}
const exampleLog=()=>Array.from({length:38},(_,i)=>({time:new Date().setHours([6,7,7,8,8,8,8,9,9,9,9,9,9,9,10,11,11,12,12,12,12,13,14,14,15,15,16,17,17,17,18,18,18,18,18,19,20,22][i],i*13%60,0,0),level:-48+i*11%32,label:['音乐声','说话声','鸟鸣声','脚步声','说话声','键盘声','音乐声','键盘声','说话声'][i%9],duration:1+i%4})).sort((a,b)=>a.time-b.time);
const features={
 data:()=>({
  localService,library,nameDraft:'',clips:[],learning:false,recording:false,percent:0,learnNote:'',testNote:'',sampleMode:'',
  level:-96,meters:[0,0],signals:[],focusSignal:null,radarSample:false,saveDiary:readStore('opt',false),entries:readStore('diary'),day:dateKey(Date.now()),example:false,summary:'',summarizing:false,detailHour:null,
  dialogue:newDialogue(),askBusy:false,choices:[],quick:['我在看字幕，请说慢一点。','麻烦再说一遍。','可以打字告诉我吗？','好，谢谢！']
 }),
 computed:{
  todayItems(){return this.example?exampleLog():this.entries.filter(e=>dateKey(e.time)===this.day)},
  dayStats(){
   const hours=Array.from({length:24},(_,i)=>({i,count:0,level:0})),freq=new Map();
   for(const e of this.todayItems){const h=hours[new Date(e.time).getHours()];h.count++;h.level+=e.level;freq.set(e.label,(freq.get(e.label)||0)+1)}
   const popular=[...freq.entries()].sort((a,b)=>b[1]-a[1]);
   const max=Math.max(1,...hours.map(x=>x.count));
   hours.forEach(h=>h.level=h.count?Math.round(h.level/h.count):-96);
   return {hours,popular,max,peak:hours.find(e=>e.count===max)?.i}
  },
  chartLine(){return this.dayStats.hours.map(h=>((h.i+.5)*40)+','+(h.count?Math.max(5,-h.level*1.8):175)).join(' ')},
  chosenEvents(){return this.todayItems.filter(e=>(!this.filterDay||e.label===this.filterDay)&&(this.detailHour===null||new Date(e.time).getHours()===this.detailHour)).slice().reverse()},
  overview(){let x=this.dayStats;return this.todayItems.length?'共记录 '+this.todayItems.length+' 个声音事件，'+x.popular[0][0]+' 最常出现。'+pad(x.peak)+':00 至 '+pad(x.peak+1)+':00 的记录最多。':'开启日记后，在实时感知中聆听周围的声音。'}
 },
 methods:{
  enterFeature(){
   if(this.tab==='home')this.startHouse();
   if(this.live){this.focusSignal=null;this.level=-96;this.signals=[];this.radarSample=false;this.meters=[0,0]}
  },
  leaveFeature(){
   if(this.tab==='home')this.endHouse();
   stopInput();
   this.learning=this.recording=false;this.percent=0;replyRun++;this.askBusy=false;
   this.radarsOff();this.cancelStudio()
  },
  radarsOff(){splitter?.disconnect();splitter=null;channelMeters=[];this.radarSample=false;this.signals=[];this.meters=[0,0]},
  stereo(node){
   this.radarsOff();splitter=context.createChannelSplitter(2);node.connect(splitter);
   channelMeters=[0,1].map(i=>{const a=context.createAnalyser();a.fftSize=1024;splitter.connect(a,i);return a})
  },
  readLevels(){
   if(!channelMeters.length)return;
   this.meters=channelMeters.map(a=>{const v=new Float32Array(1024);a.getFloatTimeDomainData(v);return rms(v)});
   this.level=db(Math.max(...this.meters))
  },
  async previewRadar(){
   if(this.listening){await this.mic();return}
   this.cleanup();this.busy=true;const id=session;
   try{
    await getContext().resume();await loadAI();if(id!==session)return;
    const clip=synth(context,scenes[3]);
    track=context.createBufferSource();track.buffer=clip;track.loop=true;
    const pan=context.createStereoPanner();track.connect(pan);
    for(let i=0;i<=300;i++)pan.pan.linearRampToValueAtTime(.82*Math.sin(i*.93),context.currentTime+i);
    this.listening=true;begin=performance.now();this.attach(pan,id);this.radarSample=true;this.status='咖啡馆 · 立体声演示，不写入日记';track.start()
   }catch{this.toast('无法加载演示')}finally{this.busy=false}
  },
  updateRadar(result,stamp,avgLevel){
   const labels=new Set(),signals=[];
   for(const s of [result,...(result.extra||[])]){
    const label=s.label.replace(/^疑似/,'');if(labels.has(label)||['安静','声音不明确'].includes(label))continue;
    labels.add(label);const previous=this.log.findLast(e=>e.label===s.label);
    const event={...s,at:stamp,duration:.975,level:avgLevel,wall:Date.now()};
    if(previous&&stamp-previous.at-previous.duration<.45){
     previous.duration=stamp-previous.at+.975;previous.level=avgLevel;previous.score=s.score;signals.push(previous);
    }else{
     signals.push(event);this.log.push(event);if(signals.length===1)this.wristAlert(s.label,this.radarSample);if(this.log.length>100)this.log.shift();
     if(this.favorites.includes(s.label)&&this.haptic)navigator.vibrate?.([130,100,130]);else if(signals.length===1)this.pulse(this.log.length-1)
    }
    if(this.saveDiary&&!this.radarSample){
     const prev=this.entries.findLast(e=>e.label===s.label&&e.source!=="安卓");
     if(prev&&event.wall-prev.time-prev.duration*1000<560&&dateKey(prev.time)===dateKey(event.wall))prev.duration=(event.wall-prev.time)/1000+.975;
     else this.entries.push({label:s.label,time:event.wall,level:event.level,duration:.975});
     if(this.entries.length>5000)this.entries.shift();
     try{this.diaryWrite(this.entries.findLast(e=>e.label===s.label&&e.source!=='安卓'));this.summary=''}catch{this.saveDiary=false;this.toast('存储空间不足，已暂停记录')}
    }
    if(signals.length===3)break
   }
   this.signals=signals.sort((a,b)=>Number(this.favorites.includes(b.label))-Number(this.favorites.includes(a.label)));this.$nextTick(()=>{const el=this.$refs.list;if(el)el.scrollTop=el.scrollHeight})
  },
  drawRadar(g,w,h,bins,t){
   if(t-(this._meterTime||0)>100){this.readLevels();this._meterTime=t}
   const rad=Math.min(h*.39,w*.39),x=w/2,y=h*.46;
   g.translate(x,y);
   const bg=g.createRadialGradient(0,0,0,0,0,rad*1.35);bg.addColorStop(0,'#163f4d');bg.addColorStop(1,'#09111d');g.fillStyle=bg;g.fillRect(-x,-y,w,h);
   for(let k=1;k<=5;k++){g.beginPath();g.arc(0,0,k*rad/5,0,7);g.strokeStyle='#74e6ee30';g.stroke()}
   for(let j=0;j<120;j++){
    g.rotate(Math.PI/60);g.fillStyle=j%10?'#85d8ff64':'#84fadb';g.fillRect(rad*.98,0,j%10?3:9,1);
    const gain=bins?bins[Math.abs(60-j)*2]/255:0;
    g.fillStyle=j%3?'#67edcfaa':'#85baff';g.fillRect(rad*.235,0,rad*(.024+gain*.37),1.6)
   }
   if(!this.reduced&&this.listening){g.rotate(t/1600);const grd=g.createConicGradient(0,0,0);grd.addColorStop(0,'#42fff22b');grd.addColorStop(.17,'#42fff200');g.fillStyle=grd;g.beginPath();g.arc(0,0,rad*.975,0,7);g.fill()}
  },
  toggleDiary(){try{if(!this.account)storeData('opt',!this.saveDiary);this.saveDiary=!this.saveDiary;if(this.account)this.accountSync({saveDiary:this.saveDiary});this.toast(this.saveDiary?'已开启，仅记录实时感知的声音事件':'已停止写入日记')}catch{this.toast('浏览器不允许保存设置')}},
  async summarize(){
   const id=this.day+this.example;this.summarizing=true;
   try{const r=await jsonApi('summary',{统计:this.overview,类别及次数:this.dayStats.popular.slice(0,15),限制:'只概括已知总数、最高峰时段和主要类别，不推断趋势'});if(id===this.day+this.example&&r.summary){
    const validTimes=this.overview.match(/\d{1,2}:\d{2}/g)||[];
    const wrongTime=(r.summary.match(/\d{1,2}:\d{2}/g)||[]).some(t=>!validTimes.includes(t));
    this.summary=wrongTime?'':r.summary;
    if(wrongTime)this.toast('摘要时段与原始记录不符，已保留统计结果')
   }}
   catch{this.toast('本机 Qwen 暂不可用，已保留统计摘要')}finally{this.summarizing=false}
  },
  deleteDay(){if(this.example||!confirm('删除 '+this.day+(this.account?' 的账号事件记录？':' 的本机事件记录？')))return;this.entries=this.entries.filter(e=>dateKey(e.time)!==this.day);if(this.account){for(const [id,e] of this._events)if(dateKey(e.time)===this.day)this._events.delete(id);this.accountSync({removeDay:new Date(this.day+'T00:00:00').getTime()})}else storeData('diary',this.entries);this.summary='';this.detailHour=null},
  resetDay(){this.filterDay='';this.detailHour=null;this.summary=''},
  async sample(test=false,f=null){
   if(this.learning)return;this.learning=true;this.testNote='';this.sampleMode=test?'test':'record';this.learnNote='正在准备…';this.percent=0;const id=session;
   try{
    let audio;
    if(f){
     const buf=await getContext().decodeAudioData(await f.arrayBuffer());audio=toMono(buf.getChannelData(0).slice(0,buf.sampleRate*12),buf.sampleRate)
    }else{
     const parts=[];let size=0;this.recording=true;
     if(!await capture(part=>{parts.push(part);size+=part.length;this.percent=Math.min(100,Math.round(size/context.sampleRate/3*100))}))return;
     this.learnNote='请发出目标声音 · 录制 3 秒';
     const start=Date.now();while(size<context.sampleRate*3&&session===id&&Date.now()-start<4800)await waitMs(80);
     if(id!==session)return;
     stopInput();this.recording=false;audio=combine(parts)
    }
    this.learnNote='提取声音特征…';
    if(audio.length<5000||rms(audio)<.001)throw Error('声音太短或太轻，请重新录制');
    let best=0,pos=0;
    for(let j=0;j<audio.length;j+=3200){const sl=audio.subarray(j,j+15600),power=rms(sl)*Math.sqrt(sl.length);if(power>best){pos=j;best=power}}
    const {vector}=await analyzeChunk(audio.subarray(pos,pos+15600),true);
    if(session!==id)return;
    if(test){const match=nearestSound(vector);this.testNote=match?match.label+' · 相似度 '+Math.round(match.score*100)+'%':'未匹配到相似的个人声音';this.learnNote='试听匹配完成'}
    else{this.clips.push(vector.map(x=>+x.toFixed(5)));this.learnNote='已提取第 '+this.clips.length+' 段特征'}
   }catch(err){if(session===id){stopInput();this.learnNote=err.name==='NotAllowedError'?'请允许麦克风访问':err.message}}
   finally{if(id===session){this.learning=this.recording=false;this.percent=0}}
  },
  saveSample(){
   const name=this.nameDraft.trim();if(!name||this.clips.length<2)return this.toast('请填写名称，至少采集两段声音');
   if(library.some(e=>e.name===name))return this.toast('请使用不重复的声音名称');
   library.push({name,samples:this.clips.slice()});
   try{storeData('voices',library);this.nameDraft='';this.clips=[];this.learnNote='已保存，可在声音雷达中自动匹配';this.toast('已加入个人声音库')}
   catch{library.pop();this.toast('存储空间不足')}
  },
  forget(i){if(confirm('删除「'+library[i].name+'」及其特征？')){library.splice(i,1);storeData('voices',library);this.testNote=''}},

  clearSuggestions(){replyRun++;this.askBusy=false;this.choices=[]},
  async suggest(msg){
   const id=++replyRun;this.askBusy=true;
   try{
    const info=await jsonApi('reply',{text:msg});
    if(id!==replyRun)return;
    const items=(info.items||[]).filter(t=>typeof t==='string'&&t.length<=38&&!/[0-9]|向[东西南北]|直走|左转|右转|付款/.test(t));
    if(/怎么走|路线|地铁站|在哪里|在哪儿/.test(msg))items.unshift('请在地图上指给我看。','能写一下目的地吗？');
    this.choices=[...new Set(items)].slice(0,3)
   }catch{if(id===replyRun)this.toast('本机 Qwen 暂不可用，可以选择常用语')}
   finally{if(id===replyRun)this.askBusy=false}
  },
 }
};

