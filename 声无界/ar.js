// 声无界 · AR 字幕视图 · 张轩博
icons.Lens='<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4"/><path d="M6 12h2m2-3v6m4-8v10m3-6v2"/>';
icons.Camera='<path d="M3 6h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>';
const phoneLens=window.SwjLens;
const lensModes=[['film','Film','观影'],['meet','Radio','感知'],['talk','MessagesSquare','交流']];
const lensSamples={tv:'下一站，海湾公园。',file:'下一站，海湾公园。',meet:['我来准备现场演示。','我们周五一起看一下初稿吧。','好，我把会议记录发给大家。'],sound:'门铃声',talk:'明天下午两点见，可以吗？'};
const lensClamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function lensSubtitles(text){
 const seconds=s=>s.replace(',','.').split(':').reduce((t,n)=>60*t+Number(n),0);
 return text.replace(/\r/g,'').split(/\n\s*\n/).flatMap(part=>{
  const m=part.match(/(?:^|\n)((?:\d+:)?\d\d:\d\d[.,]\d+)\s*-->\s*((?:\d+:)?\d\d:\d\d[.,]\d+)[^\n]*\n([\s\S]+)/);
  if(!m)return [];
  const start=seconds(m[1]),end=seconds(m[2]),text=m[3].replace(/<[^>]*>/g,'').trim();
  return end>start&&text?[{start,end,text}]:[]
 })
}
// 跟踪点选区域的局部纹理。只保留一块亮度模板，低反差、遮挡或超出搜索半径时停止。
function lensTracker(video,view,point,notify){
 const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true});
 const w=c.width=216,h=c.height=Math.round(w*view.clientHeight/view.clientWidth);
 let x=Math.round(w*point.x/100),y=Math.round(h*point.y/100),base,miss=0;
 function step(){
  if(!video.videoWidth||video.readyState<2)return;
  const scale=Math.max(w/video.videoWidth,h/video.videoHeight),vw=video.videoWidth*scale,vh=video.videoHeight*scale;
  g.drawImage(video,(w-vw)/2,(h-vh)/2,vw,vh);
  const rgba=g.getImageData(0,0,w,h).data,gray=new Uint8Array(w*h);
  for(let i=0;i<gray.length;i++)gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])>>2;
  const patch=(u,v)=>{const a=[];for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++)a.push(gray[(v+j)*w+u+i]);return a};
  if(!base){
   if(x<8||x>w-9||y<8||y>h-9)return notify(null);
   base=patch(x,y);
   if(Math.max(...base)-Math.min(...base)<32)return notify(null);
   return notify(point)
  }
  let best=1e9,bx=x,by=y;
  for(let j=Math.max(y-11,7);j<=Math.min(y+11,h-8);j++)
   for(let i=Math.max(x-11,7);i<=Math.min(x+11,w-8);i++){
    let score=(Math.abs(i-x)+Math.abs(j-y))*15,k=0;
    for(let v=-7;v<=7&&score<best;v++)for(let u=-7;u<=7;u++)score+=Math.abs(gray[(j+v)*w+i+u]-base[k++]);
    if(score<best){best=score;bx=i;by=j}
   }
  if(best>225*26){if(++miss>3)notify(null);return}
  miss=0;x=bx;y=by;notify({x:x/w*100,y:y/h*100})
 }
 return setInterval(step,90)
}
// 共用桌面应用的本地识别模型。一次只提交一段，切换模式后丢弃旧结果。
async function lensListen(sound,emit,signal,who){
 if(!sound&&!localService)throw Error('请从本机 Django 服务开启转写');
 let parts=[],n=0,quietFrames=0,busy=false,speaker;
 if(sound)await loadAI();
 if(signal.aborted)return;
 await capture(async a=>{
  if(signal.aborted)return;
  const rate=context.sampleRate,quiet=rms(a)<.006;
  if(!sound&&!n&&quiet)return;
  if(!n)speaker=who();
  n+=a.length;parts.push(a);quietFrames=quiet?quietFrames+a.length:0;
  if(n<rate*(sound?.975:4.5)&&(sound||quietFrames<rate*.4))return;
  if(busy&&n<rate*7)return;
  const input=combine(parts),tag=speaker;parts=[];n=quietFrames=0;
  if(input.length<4000||busy)return;
  busy=true;
  try{
   if(sound){
    const r=await analyzeChunk(input);
    if(!signal.aborted&&!/安静|不明确/.test(r.label))emit('line',r.label)
   }else{
    const data=await (await api('asr',input,{},signal)).json();
    if(!signal.aborted&&data.length)emit('line',data.map(x=>x.text).join(' '),tag,data.at(-1).tone)
   }
  }catch{if(!signal.aborted)emit('error','识别暂停，请重试')}
  finally{busy=false}
 })
}
const ArLens={
 components:{'sign-room':typeof SignRoom==='undefined'?{}:SignRoom},
 props:{initial:String,embedded:Boolean},emits:['exit'],
 data(){return {dialogue:this.$root.dialogue||newDialogue(),reading:false,mode:this.initial,source:this.initial==='film'?'tv':this.initial,modes:lensModes,cam:false,pending:false,front:false,
  preview:true,recording:false,text:'',tone:'',speaker:1,saidBy:1,draft:'',self:false,lines:[],history:false,
  point:null,trackState:'',hint:'',enlarge:false,ready:false,pos:0,duration:0,play:false,fileName:'',sub:[],linked:false,
  android:!!phoneLens,typing:false,manual:'',sampleMovie:false,bound:48,displayOnly:false,subNote:'',names:['发言人 A','发言人 B','发言人 C']}},
 computed:{
  film(){return this.mode==='film'},meeting(){return this.source==='meet'},talk(){return this.mode==='talk'},file(){return this.source==='file'},
  options(){return this.film?[['tv','电视 / 银幕'],['file','本机视频']]:[['meet','会议'],['sound','环境声音']]},
  label(){return this.meeting?this.names[this.preview?this.speaker:this.saidBy]:this.talk?(this.self?'我的回复':'对方'):this.source==='sound'?'环境声音':this.file?'影片字幕':'现场对白'},
  caption(){
   if(this.preview)return this.meeting?lensSamples.meet[this.speaker]:lensSamples[this.source];
   if(!this.file)return this.text;
   const host=this.$root,items=this.linked&&!this.sub.length?(host.edited||host.cues.length?host.cues:host.instant):this.sub;
   return items.filter(c=>this.pos>=c.start&&this.pos<c.end).map(c=>c.kind==='sound'?'['+c.text+']':c.text).join(' ')
  },
  help(){
   if(this.hint)return this.hint;
   if(this.file)return this.subNote||(this.linked?this.$root.speechHint||'跟随影音工坊字幕':'选择视频后可导入 SRT 或 VTT 字幕');
   if(this.trackState)return this.trackState;
   if(this.cam)return '点选轮廓清晰的位置，让字幕跟随画面';
   if(this.recording)return this.source==='sound'?'正在识别环境声音':'正在聆听，短暂停顿后显示字幕';
   if(this.meeting)return '手动选择发言人，按发言顺序记录';
   if(this.source==='sound')return '本机识别声音类别，位置由你标记';
   return this.talk?'开启转写听对方说，也可以打字回复':'对准电视或银幕，开启转写收听外放对白'
  }
 },
 template:`
 <component :is="embedded?'section':'dialog'" class="arLens" ref="dialog" :aria-label="embedded?'面对面交流':'AR 字幕'" @cancel.prevent="close()" :class="{arWide:displayOnly,embedded}">
  <div v-if="!embedded" class="arTop">
   <strong><i-c n="Lens"></i-c> AR 字幕</strong>
   <div class="arSwitch"><button v-for="[id,icon,name] in modes" :aria-pressed="mode===id" @click="change(id)"><i-c :n="icon"></i-c>{{name}}</button></div>
   <button aria-label="退出 AR 字幕" @click="close(true)" class="arQuit"><i-c n="X"></i-c></button>
  </div>
  <sign-room v-if="talk" ref="sign" :state="dialogue" :recording="recording" :reading="reading" :notice="hint" :android="android" :embedded="embedded" @listen="mic" @lens="embedded?$root.openLens($event):change($event)" @stop="stopMic();stopVoice()" @read="reply" @notify="message"></sign-room>
  <div class="arBody" v-show="!talk">
   <div class="arView" ref="view" :data-source="source" :class="{arSample:preview}" @click="place">
    <video v-show="cam" ref="camera" muted playsinline autoplay></video>
    <video v-show="file&&fileName" ref="film" playsinline @timeupdate="pos=$event.target.currentTime" @loadedmetadata="loaded" @play="play=true" @pause="play=false" @error="videoError"></video>
    <div class="arHud" @click.stop>
     <span class="arStatus" :class="{isOn:recording||cam}"><i></i>{{preview?'示例画面':sampleMovie?'示例短片':file?'本机视频':recording?(source==='sound'?'识别中':'转写中'):cam?'取景中':'文字模式'}}</span>
     <div class="arTools">
      <button v-if="cam" aria-label="切换镜头" @click="turn"><i-c n="RotateCw"></i-c></button>
      <button v-if="point" aria-label="重置位置" @click="resetPoint"><i-c n="RotateCcw"></i-c></button>
      <button :aria-pressed="enlarge" aria-label="放大字幕" @click="enlarge=!enlarge">Aa</button>
      <button v-if="!displayOnly" aria-label="沉浸观看" @click="displayOnly=true"><i-c n="Maximize"></i-c></button>
      <button v-else aria-label="退出沉浸观看" @click="displayOnly=false"><i-c n="Minimize"></i-c></button>
     </div>
    </div>
    <div v-if="point" class="arTarget" :style="{left:point.x+'%',top:point.y+'%'}"></div>
    <div class="arBubble" ref="bubble" :class="{isBig:enlarge,isMine:self}" role="status" :style="bubbleStyle()" v-show="caption||(!file&&!cam)">
     <div v-if="caption"><i-c :n="film?'Captions':self?'Volume2':'AudioLines'"></i-c>{{label}}<small v-if="tone"> · {{tone}}</small></div>
     {{caption||(recording?'正在聆听…':'等待输入')}}
    </div>
    <div class="arSeek" v-if="file&&ready" @click.stop>
     <button @click="togglePlay" :aria-label="play?'暂停':'播放'"><i-c :n="play?'Pause':'Play'"></i-c></button>
     <span>{{clock(pos)}}</span><input type="range" min="0" :max="duration" step="0.05" :value="pos" @input="$refs.film.currentTime=Number($event.target.value)" aria-label="视频进度"><span>{{clock(duration)}}</span>
    </div>
    <div class="arNote" v-if="displayOnly&&hint">{{hint}}</div>
   </div>
   <div class="arPanel">
    <div class="arSub"><button v-for="[key,name] in options" @click="change(mode,key)" :aria-pressed="source===key">{{name}}</button></div>
    <p class="arHint" role="status">{{help}}</p>
    <div class="arPeople" v-if="meeting">
     <button v-for="(name,i) in names" :aria-pressed="speaker===i" @click="choose(i)">{{name}}</button>
    </div>
    <div class="arActions" v-if="file">
     <button class="arGo" @click="$refs.picker.click()"><i-c n="FileVideo"></i-c>{{fileName?'更换视频':'选择视频'}}</button>
     <button :disabled="!ready" @click="$refs.subs.click()"><i-c n="Captions"></i-c>导入字幕</button>
     <input hidden type="file" accept="video/*" ref="picker" @change="pickVideo">
     <input hidden type="file" accept=".srt,.vtt,text/vtt,application/x-subrip" ref="subs" @change="pickSubs">
    </div>
    <div v-else class="arActions">
     <button class="arGo" :class="{arStop:recording}" @click="mic"><i-c :n="recording?'Square':'Mic'"></i-c>{{recording?'停止':source==='sound'?'开始识别':'开始转写'}}</button>
     <button :disabled="pending" :aria-pressed="cam" @click="camera"><i-c n="Camera"></i-c>{{cam?'关闭取景':pending?'准备中':'开启取景'}}</button>
     <button v-if="meeting" aria-label="手动输入发言" :aria-expanded="typing" @click="typing=!typing"><i-c n="Keyboard"></i-c></button>
    </div>
    <button class="arDemo" v-if="file&&!fileName" @click="sample"><i-c n="CirclePlay"></i-c>体验短片「下一站，海湾」</button>
    <form class="arReply arManual" v-if="typing" @submit.prevent="addText">
     <input v-model="manual" maxlength="240" aria-label="手动输入发言内容" :placeholder="meeting?'输入'+names[speaker]+'的发言':'输入对方的话'">
     <button :disabled="!manual.trim()">显示</button>
    </form>
    <div class="arRecent" v-if="!file">
     <button @click="history=!history" :aria-expanded="history"><i-c n="NotebookPen"></i-c>{{meeting?'会议记录':'本次记录'}} · {{lines.length}}<i-c :n="history?'ChevronUp':'ChevronDown'"></i-c></button>
     <template v-if="history"><p v-if="!lines.length">本次记录为空，示例不会记入。</p>
      <p v-for="l in lines"><small>{{l.at}}　{{l.who}}</small>{{l.text}}</p>
      <button v-if="lines.length" @click="copy">复制记录</button><button v-if="lines.length" @click="lines=[]">清空</button>
     </template>
    </div>
    <small class="arFine">{{file?fileName||'仅播放你选择的文件':(android&&source!=='sound'?'系统语音服务可能联网，请先征得同意。':'请先征得在场人员同意。')+'取景画面仅在本机处理。'}}</small>
   </div>
  </div>
 </component>`,
 methods:{
  clock(t){return [Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':')},
  bubbleStyle(){
   const p=this.point,px=p?p.x:this.meeting&&this.preview?[21,52,79][this.speaker]:50;
   const limit=this.bound;
   return {left:lensClamp(px,limit,100-limit)+'%',top:(p?lensClamp(p.y+(p.y>65?-16:15),28,78):this.film?72:70)+'%'}
  },
  message(s){this.hint=s;clearTimeout(this._clear);this._clear=setTimeout(()=>this.hint='',4800)},
  choose(i){this.speaker=i;this.resetPoint();if(!this.preview&&!this.recording)this.text=''},
  change(mode,key){
   if(this.mode===mode&&(!key||this.source===key))return;
   this.$refs.sign?.hide();
   this.shutdown();this.mode=mode;this.source=key||(mode==='film'?'tv':mode);
   this.preview=true;this.text=this.tone=this.draft=this.manual=this.hint='';this.self=this.history=this.typing=false;
   this.lines=this._logs[this.source]||=[];this.speaker=1;
   if(this.file&&this.$root.originalFile&&!this.$root.audioOnly)this.loadFile(this.$root.originalFile,true)
  },
  real(){if(this.preview){this.preview=false;this.text=this.tone='';this.self=false}},
  resetPoint(){clearInterval(this._follow);this.point=null;this.trackState=''},
  place(e){
   if(!this.cam&&!this.ready&&!this.preview)return;
   const v=this.$refs.view,r=v.getBoundingClientRect();
   this.resetPoint();this.point={x:100*(e.clientX-r.left)/r.width,y:100*(e.clientY-r.top)/r.height};
   if(!this.cam)return;
   this._follow=lensTracker(this.$refs.camera,v,this.point,p=>{
    if(!p){clearInterval(this._follow);this.trackState='跟踪丢失，轻点轮廓清晰的位置重新跟随';return}
    this.trackState='正在跟随选点 · 轻点可换位置';this.point=p
   })
  },
  stopCam(){
   this._camId++;this.pending=this.cam=false;this.resetPoint();
   const v=this.$refs.camera;
   if(v){v.srcObject?.getTracks().forEach(t=>t.stop());v.srcObject=null}
  },
  async turn(){this.front=!this.front;this.stopCam();await this.camera()},
  async camera(){
   if(this.cam){this.stopCam();return}
   if(this.pending)return;
   const n=++this._camId;this.pending=true;this.hint='';
   try{
    const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:this.front?'user':'environment'}},audio:false});
    if(n!==this._camId){s.getTracks().forEach(t=>t.stop());return}
    this.real();this.resetPoint();
    const v=this.$refs.camera;v.srcObject=s;
    s.getVideoTracks()[0].onended=()=>{if(n===this._camId)this.stopCam()};
    this.cam=true;await v.play()
   }catch{if(n===this._camId){this.stopCam();this.message('无法取景，请检查相机权限或占用。仍可单独转写。')}}
   finally{if(n===this._camId)this.pending=false}
  },
  stopMic(){
   this._micId++;this.recording=false;
   if(this.$refs.sign)this.$refs.sign.partial='';
   if(phoneLens)phoneLens.stop();else if(this._abort){this._abort.abort();this._abort=null;stopInput()}
  },
  async mic(){
   if(this.recording){this.stopMic();return}
   this.stopVoice();this.real();this.recording=true;this.hint=this.text=this.tone='';this.self=false;
   const id=++this._micId,sound=this.source==='sound';
   if(phoneLens){phoneLens.listen(sound,id);return}
   this._abort=new AbortController();
   try{await lensListen(sound,(...args)=>this.result(id,...args),this._abort.signal,()=>this.speaker)}
   catch(e){if(this._micId===id){this.stopMic();this.message(!localService&&!sound?'请从本机 Django 服务开启转写':'请检查麦克风权限或模型是否就绪')}}
  },
  result(id,kind,text,speaker,tone){
   if(id!==this._micId)return;
   if(kind==='error'){this.stopMic();this.message(text);return}
   this.saidBy=speaker??this.speaker;this.self=false;this.text=text;this.tone=this.$root.toneEnabled?tone||'':'';
   if(this.talk){this.$refs.sign?.receive(text,kind,this.tone);return}
   if(kind==='line')this.log(this.label,text)
  },
  addText(){
   const text=this.manual.trim();if(!text)return;
   this.stopMic();this.stopVoice();this.real();this.hint=this.tone=this.manual='';this.self=false;
   this.text=text;this.saidBy=this.speaker;this.log(this.label+'（手动）',text)
  },
  log(who,text){
   if(this.source==='sound'&&this.lines[0]?.text===text)return;
   this.lines.unshift({at:new Date().toTimeString().slice(0,8),who,text});if(this.lines.length>300)this.lines.pop()
  },
  async copy(){
   const s=this.lines.slice().reverse().map(l=>l.at+' '+l.who+'　'+l.text).join('\n');
   try{if(phoneLens)phoneLens.copy(s);else await navigator.clipboard.writeText(s);this.message('记录已复制')}
   catch{this.message('复制失败，可以长按文字选取')}
  },
  stopVoice(){
   this._voice++;this.reading=false;
   if(phoneLens)phoneLens.silence();
   else if(this._audio){this._audio.pause();URL.revokeObjectURL(this._audio.src);this._audio=null}
  },
  sentenceResult(id,data){this.$refs.sign?.sentenceResult(id,data)},
  voiceEnded(token,failed){
   if(token!==this._voice)return;
   this.reading=false;
   if(failed)this.message('中文朗读不可用，请检查语音引擎。可继续使用文字。')
  },
  async reply(text){
   if(!text)return;
   this.stopMic();this.stopVoice();this.reading=true;
   if(phoneLens){phoneLens.speak(text,this._voice);return}
   const token=this._voice;
   try{
    const blob=await (await api('speak',text)).blob();
    if(token!==this._voice)return;
    const audio=this._audio=new Audio(URL.createObjectURL(blob));
    audio.onended=()=>{if(token===this._voice)this.stopVoice()};await audio.play()
   }catch{if(token===this._voice){this.stopVoice();this.message('朗读暂不可用，已显示大字回复')}}
  },
  pickVideo(e){const f=e.target.files[0];e.target.value='';if(f)this.loadFile(f,false)},
  async sample(){
   const id=this._mediaId;
   try{
    const response=await fetch('assets/story.mp4');
    if(!response.ok)throw Error();
    const blob=await response.blob();
    if(id!==this._mediaId||!this.file)return;
    this.loadFile(new File([blob],'下一站，海湾.mp4',{type:'video/mp4'}),false,true);
    this.sub=[{start:0,end:2.2,text:'[ 列车提示音 ]'},{start:2.48,end:4.49,text:'欢迎乘坐本次列车。'},
              {start:5.12,end:6.05,text:'下一站。'},{start:6.24,end:7.43,text:'海湾公园。'}];
    this.subNote='示例短片 · 对白与环境声字幕';
    this.togglePlay()
   }catch{this.message('示例短片加载失败，请选择本地视频')}
  },
  loadFile(f,linked,sample=false){
   this.clearVideo();this.real();this.linked=linked;this.fileName=f.name;
   this.sampleMovie=sample;
   const v=this.$refs.film;this._url=URL.createObjectURL(f);v.src=this._url;v.load();
   if(!sample&&!linked&&!phoneLens&&localService&&f.size<600*1024*1024)this.transcribe(f)
  },
  async transcribe(f){
   const {signal}=this._job=new AbortController();
   this.subNote='正在生成对白字幕…';
   try{
    const pcm=await (await api('pcm',f,{},signal)).arrayBuffer();
    const rows=await (await api('asr',pcm,{},signal)).json();
    if(signal.aborted)return;
    this.sub=rows;this.subNote=rows.length?'已生成 '+rows.length+' 段对白':'未听清对白，可导入字幕'
   }catch{if(!signal.aborted)this.subNote='自动转写不可用，可导入字幕'}
  },
  loaded(){
   const v=this.$refs.film;if(!this.fileName||!Number.isFinite(v.duration))return;
   this.duration=v.duration;this.ready=true;
   if(this.linked)v.currentTime=this.$root.pos
  },
  togglePlay(){const v=this.$refs.film;if(v.paused)v.play().catch(()=>this.message('无法播放该格式'));else v.pause()},
  videoError(){if(this.fileName){this.clearVideo();this.preview=true;this.message('无法解码，请换用 H.264 MP4 视频')}},
  async pickSubs(e){
   const f=e.target.files[0],url=this._url;e.target.value='';if(!f)return;
   try{
    if(f.size>4*1024*1024)throw Error();
    const rows=lensSubtitles(await f.text());
    if(url!==this._url)return;
    if(!rows.length)throw Error();
    this._job?.abort();this.sub=rows;this.subNote='已导入 '+rows.length+' 条字幕'
   }catch{this.message('请使用 4 MiB 内的 UTF-8 SRT 或 VTT 字幕')}
  },
  clearVideo(){
   this._mediaId++;this._job?.abort();this.resetPoint();this.sampleMovie=false;
   const v=this.$refs.film;
   if(this._url){
    v?.pause();if(this.ready&&this.linked&&this.$root.filename)this.$root.seek(v.currentTime);
    this.fileName='';v?.removeAttribute('src');v?.load();URL.revokeObjectURL(this._url);this._url=null
   }
   this.ready=this.linked=this.play=false;this.sub=[];this.subNote='';this.pos=this.duration=0
  },
  shutdown(){this.stopMic();this.stopCam();this.stopVoice();this.clearVideo();clearTimeout(this._clear)},
  hide(){
   this.$refs.sign?.hide();
   if(this.cam||this.pending||this.recording){this.stopMic();this.stopCam();this.message('已停止取景和收音，请重新开启')}
   this.stopVoice();this.$refs.film?.pause()
  },
  release(){
   if(this._dead)return;this._dead=true;this.$refs.sign?.hide();this._size?.disconnect();this.shutdown();
   window.removeEventListener('pagehide',this.hide);document.removeEventListener('visibilitychange',this._vis);
   if(!this.embedded)document.documentElement.classList.remove('arOpen');if(phoneLens)window.lensUI=null
  },
  close(exitAll=false){
   if(!exitAll&&this.$refs.sign?.collapse())return;
   if(this.displayOnly){this.displayOnly=false;return}
   this.release();this.$refs.dialog.close();
   if(phoneLens)phoneLens.exit();else this.$emit('exit')
  }
 },
 mounted(){
  this._voice=this._camId=this._micId=this._mediaId=0;this._logs={[this.source]:this.lines};
  this.enlarge=!!this.$root.large;if(!this.embedded){this.$refs.dialog.showModal();document.documentElement.classList.add('arOpen')}
  this._size=new ResizeObserver(()=>{
   const {bubble,view}=this.$refs;
   if(view?.clientWidth&&bubble?.offsetWidth)this.bound=Math.min(50,50*bubble.offsetWidth/view.clientWidth+2)
  });
  this._size.observe(this.$refs.bubble);this._size.observe(this.$refs.view);
  if(this.film&&this.$root.originalFile&&!this.$root.audioOnly)this.change('film','file');
  this._vis=()=>{if(document.hidden)this.hide()};
  document.addEventListener('visibilitychange',this._vis);window.addEventListener('pagehide',this.hide);
  if(phoneLens)window.lensUI=this
 },
 beforeUnmount(){this.release()}
};
if(phoneLens){
 const initial=location.hash.slice(1);
 const root=Vue.createApp({render:()=>Vue.h(ArLens,{initial:lensModes.some(m=>m[0]===initial)?initial:'meet'})});
 root.component('i-c',{props:['n'],render(){return Vue.h('svg',{viewBox:'0 0 24 24',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none','aria-hidden':true,innerHTML:icons[this.n]})}});
 root.mount('#lens')
}
