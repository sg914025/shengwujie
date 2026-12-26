// 实时情绪字幕 · 张轩博
const toneNames={'平静':'平静','愉快':'开心','生气':'愤怒','紧张':'紧张','悲伤':'悲伤','惊讶':'惊讶','反感':'反感'};
let speechRound=0,speechKill,previewTimer,voicePipe,emotionExpiry;
function streamPhrases(vm){
 let buf=[],length=0,pause=0,partial=0,serial=0,ready=Promise.resolve(),previous,queued=0;
 const run=speechRound;
 function recognizeNow(final){
  if(!buf.length)return;
  const input=combine(buf),n=serial;
  if(final){buf=[];length=pause=partial=0;serial++}
  if(input.length<4000||queued>2)return;
  queued++;vm.speechHint='正在转写…';
  ready=ready.then(async()=>{
   if(speechRound!==run||(!final&&serial!==n))return;
   const data=await (await api('asr',input,{},speechKill.signal)).json();
   if(speechRound!==run||(!final&&serial!==n))return;
   vm.speechHint='正在聆听';
   if(!data.length)return;
   const phrase={text:data.map(x=>x.text).join(' '),tone:data.at(-1).tone,partial:!final,id:n};
   clearTimeout(previewTimer);vm.previewLine=null;vm.micLine=phrase;
   clearTimeout(emotionExpiry);emotionExpiry=setTimeout(()=>{if(run===speechRound)vm.micLine=null},6500);
   if(final){
    vm.heardLines.unshift({...phrase,at:vm.elapsed});vm.heardLines=vm.heardLines.slice(0,8);
    vm.toneBuzz(phrase)
   }
  }).catch(e=>{if(run===speechRound&&e.name!=='AbortError')vm.speechHint='转写暂不可用，请检查本地服务'}).finally(()=>queued--)
 }
 return raw=>{
  const a=new Float32Array(raw),sound=rms(a)>.006,rate=context.sampleRate;
  if(!buf.length&&!sound){previous=a;return}
  if(!buf.length&&previous){buf.push(previous);length+=previous.length;previous=null}
  buf.push(a);length+=a.length;pause=sound?0:pause+a.length;
  if(pause>rate*.38||length>rate*4.8)recognizeNow(true);
  else if(length-partial>rate*1.55&&queued===0){partial=length;recognizeNow(false)}
 }
}
const emotional={
 data:()=>({
  toneEnabled:readStore('tone',true),speechEnabled:true,micLine:null,heardLines:[],speechHint:'',instant:[],talkTone:'',previewLine:null,
  tones:[['愉快','太好了，明天我们一起出发！'],['生气','请先听我把话说完！'],['悲伤','我有点想家了。'],['紧张','等一下，刚刚是什么声音？']]
 }),
 computed:{
  liveLine(){return this.previewLine||this.micLine},
  movieSpeech(){
   if(!this.speechEnabled||this.demo||this.live)return null;
   const list=this.cues.length||this.edited?this.cues:this.instant;
   return list.find(x=>x.kind==='voice'&&x.start<=this.pos+.001&&x.end>this.pos)
  },
  movieSound(){
   if(this.demo)return this.caption;
   if(this.cues.length||this.edited)return this.cues.filter(x=>x.kind==='sound'&&x.start<=this.pos&&this.pos<x.end).map(cueText).join('  ');
   if(this.pos-this.detectedAt>1.35||!this.detected||/安静|声音不明确/.test(this.detected))return '';
   if(this.speechEnabled&&/说话|旁白|交谈|合成语音|耳语/.test(this.detected))return this.movieSpeech?'':this.speechHint.includes('失败')?'[说话声 · 转写失败]':this.instant.length?'':'[说话声 · '+(this.speechHint||'转写中')+']';
   return '['+this.detected+']'
  }
 },
 methods:{
  toneLabel(t){return this.toneEnabled?toneNames[t]||'':''},
  toneBuzz(x){if(!this.toneEnabled||!this.haptic||!x.tone||this.reduced)return;const beats={'愉快':[55,90,55],'生气':[120,60,120],'悲伤':[150],'紧张':[55,45,55,45,55]};if(beats[x.tone])navigator.vibrate?.(beats[x.tone])},
  previewTone(t){
   clearTimeout(previewTimer);this.previewLine={tone:t[0],text:t[1]};this.toneBuzz(this.previewLine);
   previewTimer=setTimeout(()=>this.previewLine=null,5200)
  },
  toggleTones(){this.toneEnabled=!this.toneEnabled;try{storeData('tone',this.toneEnabled)}catch{}},
  stopSpeech(){
   speechRound++;speechKill?.abort();speechKill=null;voicePipe=null;clearTimeout(emotionExpiry);clearTimeout(previewTimer);
   this.speechHint='';this.micLine=this.previewLine=null;this.instant=[];this.heardLines=[]
  },
  toggleSpeech(){
   this.speechEnabled=!this.speechEnabled;this.stopSpeech();
   if(this.speechEnabled){this.captions=this.enhance=true;this.prepareSpeech()}
  },
  prepareSpeech(){
   if(!this.speechEnabled)return;
   if(!localService){this.speechHint='请先启动本机服务，再从主控页面开启转写。';return}
   speechKill?.abort();speechKill=new AbortController();const run=++speechRound;
   if(this.live&&this.listening){voicePipe=streamPhrases(this);this.speechHint='正在聆听';return}
   if(this.tab==='local'&&this.duration&&this.originalFile&&!this.edited){
    if(this.duration>600||this.originalFile.size>600*1024*1024){this.speechHint='需 10 分钟、600 MiB 以内的媒体';return}
    this.preloadSpeech(run,speechKill.signal)
   }
  },
  async preloadSpeech(run,signal){
   this.speechHint='提取音轨中';
   try{
    const pcm=new Float32Array(await (await api('pcm',this.originalFile,{},signal)).arrayBuffer());
    const span=16000*14;
    for(let i=0;i<pcm.length;i+=span){
     if(run!==speechRound)return;
     this.speechHint='转写中 '+Math.floor(i/pcm.length*100)+'%';
     const parts=await (await api('asr',pcm.subarray(Math.max(0,i-12800),i+span+12800),{},signal)).json();
     if(run!==speechRound)return;
     const offset=Math.max(0,i-12800)/16000;
     for(const s of parts){
      const start=s.start+offset,end=s.end+offset,mid=(start+end)*8000;
      if(mid>=i&&mid<i+span)this.instant.push({...s,start,end:Math.min(this.duration,end)})
     }
    }
    if(run===speechRound)this.speechHint=this.instant.length?'已转写 '+this.instant.length+' 段对白':'未识别到清晰对白'
   }catch(e){if(run===speechRound)this.speechHint='转写失败，请检查音轨和本机服务'}
  },
  editInstant(){
   if(this.edited||this.cues.length||!this.instant.length)return;
   this.cues=this.instant.map(e=>({...e,id:++nextID,start:+e.start.toFixed(2),end:+e.end.toFixed(2)}));this.selected=this.cues[0].id;
   this.edited=this.modified=true;this.studioInfo='已导入语音字幕，可编辑后导出。';this.$nextTick(()=>this.$refs.line?.focus())
  }
 }
}
