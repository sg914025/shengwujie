// 声无界 / 张轩博
const {createApp,h}=Vue;
let context,bus,track,buffer,base=0,anchor,stream,micNode,elementNode,meter,sourceTap,collector,quiet,session=0,begin,toastID,lastBeat=-1,samples,historyBars=[];
const getContext=()=>{
 if(!context){
  context=new AudioContext();
  bus=context.createGain();bus.connect(context.destination);
 }
 return context
};
icons.ScanRoom='<path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M6 9l6-3 6 3v7l-6 3-6-3zM6 9l6 3 6-3m-6 3v7"/>';
icons.House='<path d="M3 10 12 3 21 10V21H15V14H9V21H3Z"/>';
const app=createApp({
 mixins:[accessTools,features,profileUI,studio,houseUI,emotional,scanning],
 data:()=>({
  lens:'',scenes,which:0,tab:'demo',tabs:[['live','Radio','实时感知','感知'],['talk','MessagesSquare','面对面','交流'],['home','House','家庭声场','家庭'],['demo','Film','影音工坊','影音'],['me','Fingerprint','我的','我的'],['learn','AudioLines','声音学习'],['diary','BookOpen','声音日记'],['local','Film','影音工坊']],
  playing:false,rate:1,pos:8,duration:36,volume:.75,lastVol:.75,full:false,dialog:'help',haptic:false,vibMsg:'',message:'',
  enhance:true,marks:true,captions:true,large:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
  settings:[['marks','声源标记','在示例画面中标记声音的位置'],['captions','播放器字幕','显示对白和环境声音的文字描述'],['large','放大字幕','提高画面中文字的可读性'],['reduced','减少动态效果','关闭场景粒子和标记脉冲动画'],['haptic','触觉反馈','在支持的手机上随声音事件振动']],
  filename:'',audioOnly:false,listening:false,busy:false,log:[],status:'',detected:'',detectedAt:0,elapsed:0
 }),
 computed:{
  mainTabs(){return this.tabs.slice(0,5)},
  demo(){return this.tab==='demo'},live(){return this.tab==='live'},scene(){return scenes[this.which]},
  events(){return this.demo?this.scene.events:this.live?this.log:this.cues.length?this.cues.map(q=>({...q,label:cueText(q),at:q.start,icon:q.kind==='voice'?'Users':'AudioLines',color:q.kind==='voice'?colors[1]:colors[0]})):this.log},
  current(){return this.events.findLastIndex(e=>e.at<=(this.live?this.elapsed:this.pos)+.001)},
  progress(){return this.duration?Math.min(100,this.pos/this.duration*100):0},
  caption(){return this.demo?this.events[this.current]?.caption:this.cues.length?this.cues.filter(e=>this.pos>=e.start&&this.pos<e.end).map(cueText).join("　"):this.detected},
  pins(){
   const list=this.scene.events,i=this.current;
   if(i<1)return list.slice(0,1);
   if(this.which===0&&i===1)return list.slice(0,2);
   return [list[i]]
  }
 },
 methods:{
  time(t){return [Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')},
  toast(s){clearTimeout(toastID);this.message=s;toastID=setTimeout(()=>this.message='',3400)},
  openDialog(d){this.vibMsg='';this.dialog=d;this.$refs.dialog.showModal()},
  pref(k){if(k==='haptic')this.touch();else{this[k]=!this[k];if(k==='captions'&&this[k]||k==='marks'&&this[k])this.enhance=true}
   try{localStorage.setItem('swj-view',JSON.stringify([this.marks,this.captions,this.large,this.reduced]))}catch{}},
  testTouch(){this.vibMsg=navigator.vibrate?.([70,90,70,90,70])?'已发送振动测试，请确认设备是否有响应。':'当前设备或浏览器不支持网页振动。'},
  touch(){if(!this.haptic&&!navigator.vibrate?.(75)){if(this.$refs.dialog.open){this.dialog='touch';this.testTouch()}else this.toast('此浏览器不支持振动，已保留视觉提示');return}
   this.haptic=!this.haptic;if(!this.haptic)navigator.vibrate?.(0)
  },
  pulse(idx){
   if(!this.haptic||!this.enhance||idx<0)return;
   const patterns={CloudRain:[22,90,20,140,26],TrainFront:[80,110,45],Bell:[65,200,65],Waves:[230],Piano:[35,170,35],Footprints:[60,410,65],CloudLightning:[270,50,130]};
   navigator.vibrate?.(patterns[this.events[idx]?.icon]||[70,80,60])
  },
  toggleCC(){if(!this.enhance){this.enhance=true;this.captions=true}else this.captions=!this.captions},
  async fullscreen(){
   const el=this.$refs.stage;
   if(document.fullscreenElement){await document.exitFullscreen();return}
   if(this.full){this.full=false;return}
   if(el.requestFullscreen){try{await el.requestFullscreen();return}catch{}}
   this.full=true
  },
  setVolume(n){this.volume=n;if(n)this.lastVol=n;if(bus)bus.gain.value=n},
  async openLens(mode){
   if(this.job||this.busy)return this.toast('请先等待当前处理完成');
   if(this.listening)await this.mic();
   this.pause();this.lens=mode
  },
  switchTab(k){
   if(k===this.tab)return;
   if(!this.canLeave())return;this.$refs.lens?.release();this.$refs.conversation?.release();this.lens='';this.leaveFeature();
   this.cleanup();this.tab=k;window.scrollTo(0,0);this.pos=0;this.rate=1;this.enhance=true;
   if(k==='demo'){this.duration=this.scene.len;this.pos=this.which?0:8;this.prepare()}
   else if(k==="local"||k==="live"||k==="learn") loadAI().catch(()=>{});
   this.$nextTick(()=>this.enterFeature());
   document.title='声无界 · '+this.tabs.find(t=>t[0]===k)[2]
   if(location.protocol==='http:')history.replaceState(null,'','#'+k)
  },
  select(i,auto){
   this.pause();this.which=i;this.duration=this.scene.len;this.pos=0;lastBeat=-1;
   this.prepare();if(auto)this.play()
  },
  prepare(){buffer=synth(getContext(),this.scene);historyBars=[];this.makeWave()},
  makeWave(){
   const x=buffer.getChannelData(0);
   for(let i=0;i<400;i++){
    const a=Math.floor(x.length*i/400),end=Math.floor(x.length*(i+1)/400);
    let sum=0,peak=0;
    for(let j=a;j<end;j++){sum+=x[j]*x[j];peak=Math.max(peak,Math.abs(x[j]))}
    historyBars.push(Math.sqrt(sum/(end-a))*.7+peak*.3)
   }
   const max=Math.max(...historyBars),min=Math.min(...historyBars);
   historyBars=historyBars.map(v=>.12+.84*((v-min)/(max-min))**.85)
  },
  startTrack(){
   this.stopTrack();track=context.createBufferSource();track.buffer=buffer;track.playbackRate.value=this.rate;
   track.connect(bus);base=this.pos;anchor=context.currentTime;track.start(0,base);
  },
  stopTrack(){if(track){track.stop();track.disconnect();track=null}},
  async play(){
   if(this.live||!this.demo&&!this.filename)return;
   if(this.pos>=this.duration-.01)this.seek(0);
   const ctx=getContext(),id=session;this.setVolume(this.volume);
   try{
    if(ctx.state!=='running')await ctx.resume();
    if(session!==id)return;
    if(this.demo)this.startTrack();
    else{const el=this.$refs.media;el.playbackRate=this.rate;await el.play();if(session!==id){el.pause();return}}
    this.playing=true;this.pulse(this.current)
   }catch{this.toast('播放失败，请检查文件格式或浏览器声音权限')}
  },
  pause(){this.stopTrack();this.$refs.media.pause();if(this.haptic)navigator.vibrate?.(0);this.playing=false},
  toggle(){this.playing?this.pause():this.play()},
  finish(){this.pause();this.pos=this.duration},
  seek(t){
   this.pos=Math.min(this.duration,Math.max(0,t));if(this.practice&&(t<this.practice.from||t>=this.practice.to))this.repeatAt=-1;lastBeat=-1;
   if(this.demo){if(this.playing)this.startTrack()}
   else if(this.filename){this.$refs.media.currentTime=this.pos;this.detected='';frame++;if(samples)samples.fill(0);historyBars=[]}
  },
  jump(t){if(this.live)return;this.seek(t);if(!this.playing)this.play();else this.pulse(this.current)},
  speed(){const a=[.75,1,1.25,1.5,2];this.rate=a[(a.indexOf(this.rate)+1)%a.length];
   if(this.demo&&this.playing)this.startTrack();else this.$refs.media.playbackRate=this.rate},
  clearLog(){this.log=[];this.detected='';this.heardLines=[];this.micLine=null},
  cleanup(){
   this.pause();session++;this.stopSpeech();this.radarsOff();this.resetStudio();frame++;this.clearLog();this.elapsed=0;this.busy=false;this.listening=false;this.status='';historyBars=[];
   stream?.getTracks().forEach(t=>t.stop());stream=null;
   if(collector){if(collector.port)collector.port.close();else collector.onaudioprocess=null;collector.disconnect();collector=null}
   sourceTap?.disconnect();sourceTap=null;meter?.disconnect();meter=null;quiet?.disconnect();quiet=null;micNode=null;
   if(this.filename){const el=this.$refs.media;URL.revokeObjectURL(el.src);el.removeAttribute('src');el.load();this.filename=''}
  },
  async mic(){
   if(this.listening){const e=this.elapsed,list=this.log,lines=this.heardLines,latest=this.micLine;this.cleanup();this.elapsed=e;this.log=list;this.heardLines=lines;this.micLine=latest;this.status='已停止感知';return}
   if(!navigator.mediaDevices?.getUserMedia){this.status='当前页面无法访问麦克风，请通过 localhost 或 HTTPS 打开';return}
   const id=++session;this.busy=true;this.stopSpeech();this.clearLog();this.status='等待麦克风授权';
   try{
    await getContext().resume();
    const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
    if(id!==session){s.getTracks().forEach(t=>t.stop());return}
    stream=s;micNode=context.createMediaStreamSource(s);
    s.getAudioTracks()[0].onended=()=>{if(session===id){this.cleanup();this.status='麦克风已断开'}};
    begin=performance.now();this.elapsed=0;this.listening=true;this.prepareSpeech();this.attach(micNode,id)
   }catch(err){if(id===session)this.status=err.name==='NotAllowedError'?'麦克风权限未开启，请在浏览器中允许后重试':'未找到可用的麦克风，请检查设备'}
   finally{if(id===session)this.busy=false}
  },
  pick(e){const f=e.target.files?.[0];e.target.value='';if(f&&this.canLeave())this.file(f)},
  drop(e){let f=e.dataTransfer.files[0];if(f&&this.canLeave()){this.switchTab('local');this.file(f)}},
  file(f){
   this.cleanup();const ctx=getContext();if(!elementNode)elementNode=ctx.createMediaElementSource(this.$refs.media);
   this.originalFile=Vue.markRaw(f);this.filename=f.name;this.audioOnly=f.type.startsWith('audio')||/\.(wav|mp3|flac|m4a|aac|ogg)$/i.test(f.name);
   this.pos=0;this.duration=0;this.status='正在读取媒体…';this.$refs.media.src=URL.createObjectURL(f);this.$refs.media.load()
  },
  mediaReady(){
   if(!this.filename)return;const el=this.$refs.media;
   if(el.duration===Infinity){
    const id=session;
    const discover=()=>{
     if(id!==session||!Number.isFinite(el.duration))return;
     el.currentTime=0;this.mediaReady()
    };
    el.addEventListener('durationchange',discover,{once:true});
    el.currentTime=1e9;
    setTimeout(()=>{if(session===id&&!this.duration)this.badMedia()},5000);
    return
   }
   if(!Number.isFinite(el.duration)||!el.duration)return this.badMedia();
   this.duration=el.duration;this.audioOnly=!el.videoWidth;this.prepareSpeech();this.attach(elementNode,session)
  },
  badMedia(){if(this.filename){this.cleanup();this.status='无法解码文件，请选择浏览器支持的音频或视频'}},
  attach(node,id){
   this.status='正在本机加载声音模型…';this.stereo(node);
   sourceTap=node;meter=context.createAnalyser();meter.fftSize=512;node.connect(meter);if(!this.live)node.connect(bus);
   loadAI().then(async()=>{
    if(id!==session)return;
    this.status='YAMNet 已就绪 · 本地推理';
    const rate=context.sampleRate,size=Math.ceil(rate*.975);
    samples=new Float32Array(size);let off=0;
    const unit=await sampler(context,chunk=>{
     if(id!==session||!this.playing&&!this.listening)return;
     if(this.live&&!this.radarSample&&this.speechEnabled)voicePipe?.(chunk);
     let cur=0;
     while(cur<chunk.length){
      const l=Math.min(size-off,chunk.length-cur);
      samples.set(chunk.subarray(cur,cur+l),off);cur+=l;off+=l;
      if(off===size){
       const stamp=Math.max(0,(this.live?this.elapsed:this.pos)-.975*this.rate);
       const average=db(rms(samples));recognize(samples,rate,result=>{
        if(session!==id)return;if(!result){this.status='识别暂停，请重新打开媒体或麦克风';return}
        this.detected=result.label;this.detectedAt=this.pos;
        if(this.live){this.updateRadar(result,stamp,average);return}
        if(this.cues.length)return;
        if(result.label==='安静'||result.label==='声音不明确')return;
        if(this.log.some(r=>r.label===result.label&&Math.abs(r.at-stamp)<3))return;
        this.log.push({...result,at:stamp});this.log.sort((a,b)=>a.at-b.at);if(this.log.length>80)this.log.shift();
        this.pulse(this.current);this.$nextTick(()=>{const el=this.$refs.list;el.scrollTop=el.scrollHeight})
       });
       off=0
      }
     }
    });
    if(id!==session){unit.port?.close();unit.disconnect();return}
    collector=unit;quiet=context.createGain();quiet.gain.value=0;
    node.connect(collector);collector.connect(quiet);quiet.connect(context.destination);
   }).catch(()=>{if(id===session)this.status='模型未能加载，请检查 vendor 文件是否完整'})
  },
  tick(now){
   const before=this.current;
   if(this.playing){
    this.pos=this.demo?base+(context.currentTime-anchor)*this.rate:this.$refs.media.currentTime;
    if(this.practice&&this.pos>=this.practice.to)this.seek(this.practice.from);
    else if(this.pos>=this.duration&&this.duration>0)this.finish();
    if(this.current!==before)this.pulse(this.current);
    if(this.demo&&this.which===0&&this.haptic&&this.enhance&&this.pos<5&&lastBeat!==Math.floor(this.pos/.94)){
     lastBeat=Math.floor(this.pos/.94);navigator.vibrate?.([58,130,36])
    }
   }
   if(this.listening)this.elapsed=(now-begin)/1000;
   if(this.demo||this.live||this.tab==="local")this.draw(now);requestAnimationFrame(this.tick)
  },
  draw(now){
   if(this.lastFrame&&now-this.lastFrame<32)return;this.lastFrame=now;
   const fx=this.$refs.fx,wave=this.$refs.wave;if(!fx)return;
   const stamp=[fx.clientWidth,fx.clientHeight,wave?.clientWidth,this.pos,this.tab,this.which,this.filename,this.full,this.reduced].join('/');
   if(!this.playing&&!this.listening&&stamp===this.lastDraw&&!this.live)return;
   this.lastDraw=this.playing||this.listening?null:stamp;
   let bins;
   if(!this.demo&&meter&&(this.playing||this.listening)){
    bins=new Uint8Array(meter.frequencyBinCount);meter.getByteFrequencyData(bins);if(!this.live&&now-(this._meterTime||0)>100){this.readLevels();this._meterTime=now}
    if(this.playing)historyBars[Math.floor(this.progress*4)]=.08+Math.max(...bins)/280;
   }
   if(wave){
    const [g,w,h]=canvasSize(wave),step=w<520?3:4,count=Math.floor(w/step),N=historyBars.length;
    for(let i=0;i<count;i++){
     const x=i*step+1,v=historyBars[Math.floor(i/count*400)]||.085;
     const len=Math.max(2,v*h);
     g.fillStyle=x/w<=this.pos/this.duration?'#63ffe0':'rgba(224,235,251,.65)';
     g.fillRect(x,(h-len)*.5,step===3?1.6:2.3,len)
    }
   }
   const [g,w,h]=canvasSize(fx);
   if(this.live){this.drawRadar(g,w,h,bins,now);return}
   if(!this.demo){
    if(this.live||this.audioOnly&&this.filename)for(let i=-58;i<=58;i++){
     const v=bins?bins[Math.abs(i)*2]/255:0;
     const height=2+v*h*(this.live?.14:.48);
     g.fillStyle='hsla('+(181+i*.88)+',87%,75%,.68)';g.fillRect(w*.5+i*w/127,(this.live?.84:.43)*h-height*.5,w/210,height)
    }
    return
   }
   if(this.reduced||!this.playing)return;
   const t=this.pos;
   for(let i=1;i<=(this.which===0?150:46);i++){
    const r=((i*731)%97)/97,y0=(i*93.851%101)/101,x0=(i*12.337%71)/71;
    if(this.which===0){
     const x=x0*.647*w,y=((t*(.03+.32*r*r)+y0)%1)*h;
     if(y/h>.92-x/w*.45||t<5)continue;
     g.strokeStyle='rgba(190,226,255,'+(.14+r*.42)+')';g.lineWidth=.5+r;g.beginPath();g.moveTo(x,y);g.lineTo(x+r*2,y-3-r*9);g.stroke()
    }else{
     const sea=this.which===1;
     g.fillStyle='rgba(255,247,196,'+(.29+.26*Math.sin(2.8*t+23*i))+')';
     g.beginPath();g.ellipse((x0+.02*Math.sin(t*.38+i))*w,(sea?.56+y0*.35:(1+y0-t*.018%1)%1)*h,sea?r*4:r*2+.45,r*1.5+.25,0,0,Math.PI*2);g.fill()
    }
   }
  }
 },
 mounted(){
  try{const saved=JSON.parse(localStorage.getItem('swj-view'));if(saved)[this.marks,this.captions,this.large,this.reduced]=saved}catch{}
  this.prepare();requestAnimationFrame(this.tick);
  const openHash=()=>{const k=location.hash.slice(1);
    if(k==='music'){
     this.switchTab('demo');if(location.protocol==='http:')history.replaceState(null,'','#'+this.tab);return
    }
    if(k==='sign'){
    this.switchTab('talk');
    if(location.protocol==='http:')history.replaceState(null,'','#'+this.tab);
    return
   }
   if(k==='scan'){
    this.switchTab('home');
    if(this.tab==='home')this.$nextTick(()=>{if(!this.scanOpen)this.openScan()});
    if(location.protocol==='http:')history.replaceState(null,'','#'+this.tab);
    return
   }
   if(this.tabs.some(t=>t[0]===k))this.switchTab(k);if(location.protocol==='http:'&&k!==this.tab&&k)history.replaceState(null,'','#'+this.tab)};
  openHash();window.addEventListener('hashchange',openHash);
  window.addEventListener('beforeunload',e=>{if(this.modified||this.job){e.preventDefault();e.returnValue=''}});
  document.addEventListener('fullscreenchange',()=>this.full=document.fullscreenElement===this.$refs.stage);
  window.addEventListener('keydown',e=>{
   if(this.lens)return;
   if(this.$refs.dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.key==='Escape'&&this.full){this.full=false;return}
   if(!this.demo&&this.tab!=='local'||!this.demo&&!this.filename||e.target.closest('input,textarea,select'))return;
   if(e.key===' '&&e.target.closest('button,a'))return;
   const run={' ':this.toggle,ArrowLeft:()=>this.seek(this.pos-5),ArrowRight:()=>this.seek(this.pos+5),m:()=>this.setVolume(this.volume?0:this.lastVol),c:this.toggleCC,f:this.fullscreen}[e.key];
   if(run){e.preventDefault();run()}
  });
  window.addEventListener('pagehide',()=>{this.leaveFeature();this.cleanup()})
 }
});
function canvasSize(el){
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(window.devicePixelRatio||1,2);
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 const g=el.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return [g,w,h]
}
app.component('i-c',{props:['n'],render(){return h('svg',{viewBox:'0 0 24 24',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none','aria-hidden':true,innerHTML:icons[this.n]||icons.AudioLines})}});
app.component('ar-lens',ArLens);
app.mount('#app');
