// 张轩博 · 影音工坊
function cueText(c){return c.kind==='sound'?'['+c.text+']':(c.tone?'（'+c.tone+'）':'')+c.text}
function subtitleClock(t,vtt=false){const ms=Math.round(t*1000);return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+(vtt?'.':',')+String(ms%1000).padStart(3,'0')}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
let jobID=0,aborter,nextID=0;
const studio={
 data:()=>({originalFile:null,cues:[],job:'',percentDone:0,selected:null,modified:false,edited:false,studioInfo:''}),
 computed:{
  editCue(){return this.cues.find(c=>c.id===this.selected)},
  outputName(){return (this.filename||'声无界').replace(/\.[^.]*$/,'')+'-无障碍'}
 },
 methods:{
  cueText,
  canLeave(){return !(this.job||this.modified)||confirm('离开会结束当前处理并清空未保存的字幕，确定继续？')},
  resetStudio(){this.cancelStudio();this.originalFile=null;this.selected=null;this.cues=[];this.studioInfo='';this.edited=this.modified=false},
  cancelStudio(){jobID++;aborter?.abort();this.job='';this.percentDone=0},
  async sampleVideo(){
   if(!localService)return this.toast('请使用启动声无界.cmd 打开完整版');
   if(!this.canLeave())return;
   const ext=this.$refs.media.canPlayType('video/mp4; codecs="avc1.42E01E"')?'mp4':'webm';
   const f=await fetch('/assets/story.'+ext);if(f.ok)this.file(new File([await f.blob()],'下一站，海湾.'+ext,{type:'video/'+ext}));else this.toast('示例短片未找到')
  },
  async autoCues(){
   if(!this.originalFile||this.job||!this.duration)return;
   if(this.cues.length&&!confirm('重新分析将替换当前字幕，继续吗？'))return;
   this.pause();const id=++jobID;aborter=new AbortController();const signal=aborter.signal;
   this.job='提取音轨';this.percentDone=2;this.studioInfo='';
   try{
    if(this.duration>600)throw Error('自动分析暂支持 10 分钟以内的短片');
    let mono;
    if(localService)mono=new Float32Array(await (await api('pcm',this.originalFile,{},signal)).arrayBuffer());
    else{const a=await context.decodeAudioData(await this.originalFile.arrayBuffer());mono=toMono(a.getChannelData(0),a.sampleRate)}
    if(id!==jobID)return;
    this.job='分析对白、语气和环境声';this.percentDone=9;
    const pending=localService?api('asr',mono,{},signal).then(r=>r.json()).catch(()=>null):Promise.resolve(null);
    const noise=[];let prev;
    await loadAI();
    for(let i=0;i<mono.length;i+=15600){
     if(id!==jobID)return;
     const chunk=mono.subarray(i,i+15600);
     if(rms(chunk)<.002)continue;
     const x=await analyzeChunk(chunk);
     if(id!==jobID)return;
     this.percentDone=Math.floor(10+85*i/mono.length);
     const found=[x,...(x.extra||[])].find(e=>!(/说话|人声|语音|安静|交谈|耳语|旁白|不明确|儿童说话|人群声/.test(e.label))&&(e.score==null||e.score>.28));
     if(!found)continue;
     const start=i/16000,end=Math.min(this.duration,(i+15600)/16000);
     if(prev&&prev.text===found.label&&start-prev.end<.22)prev.end=end;
     else if(end-start>.1){prev={start,end,text:found.label,kind:'sound',tone:''};noise.push(prev)}
    }
    const speech=await pending;if(id!==jobID)return;
    this.cueCheckpoint();this.cues=[...(speech||[]),...noise].map(x=>({...x,id:++nextID,start:+x.start.toFixed(2),end:+Math.min(this.duration,x.end).toFixed(2)})).filter(x=>x.end>x.start).sort((a,b)=>a.start-b.start);
    this.selected=this.cues[0]?.id;this.modified=!!this.cues.length;this.edited=true;
    this.studioInfo=(speech===null?'对白转写不可用':speech.length+' 段对白')+' · '+noise.length+' 段环境声。请核对自动识别的文字、语气与时间。';this.seek(0)
   }catch(e){if(id===jobID)this.studioInfo=e.message}
   finally{if(id===jobID)this.job=''}
  },
  addCue(kind){this.cueCheckpoint();
   this.pause();const start=+Math.max(0,Math.min(this.pos,this.duration-.32)).toFixed(2);
   const c={id:++nextID,kind,start,end:+Math.min(this.duration,start+2.5).toFixed(2),tone:'',text:''};
   this.cues.push(c);this.selected=c.id;this.changeCue();this.$nextTick(()=>this.$refs.line?.focus())
  },
  changeCue(){this.modified=true;this.edited=true;this.cues.sort((a,b)=>a.start-b.start)},
  removeCue(){this.cueCheckpoint();this.cues=this.cues.filter(c=>c.id!==this.selected);this.selected=this.cues[0]?.id;this.changeCue()},
  chooseCue(c){this.pause();this.selected=c.id;this.seek(c.start)},
  async output(format){
   if(!this.cues.length||this.job)return;
   if(this.cues.some(c=>!c.text.trim()||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||c.end>this.duration+.01))return this.toast('请补全字幕，检查起止时间是否超出片长');
   const rows=this.cues.map(c=>({...c,text:cueText(c).replace(/[\n\r]/g,' ')}));
   if(format!=='mp4'){
    const vtt=format==='vtt';
    const s=(vtt?'WEBVTT\n\n':'\ufeff')+rows.map((c,i)=>(i+1)+'\n'+subtitleClock(c.start,vtt)+' --> '+subtitleClock(c.end,vtt)+'\n'+c.text.replace(/</g,'&lt;').replace(/>/g,'&gt;')+'\n').join('\n');
    download(new Blob([s],{type:'text/plain;charset=utf-8'}),this.outputName+'.'+format);this.modified=false;return
   }
   const id=++jobID;aborter=new AbortController();this.pause();this.job='在本机合成带字幕的视频';
   try{
    const meta=new TextEncoder().encode(JSON.stringify(rows));
    const resp=await api('export',new Blob([meta,this.originalFile]),{'X-Cue-Bytes':String(meta.length)},aborter.signal);
    const blob=await resp.blob();if(id===jobID){download(blob,this.outputName+'.mp4');this.toast('已生成增强版 MP4');this.modified=false}
   }catch(err){if(id===jobID)this.toast(err.message)}finally{if(id===jobID)this.job=''}
  }
 }
}
