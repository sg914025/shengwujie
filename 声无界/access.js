// 张轩博 · 声无界 · 常用辅助操作
function eventCSV(name,rows){
 const safe=v=>{const t=String(v??'');return '"'+(/^\s*[+=@-]/.test(t)&&typeof v==='string'?"'":'')+t.replaceAll('"','""')+'"'};
 download(new Blob(['\ufeff'+rows.map(row=>row.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'.csv')
}
const accessTools={
 data:()=>({repeatAt:-1,favorites:readStore('favorite',[]),filterDay:'',zoneOnly:false,revert:null}),
 computed:{
  practice(){const i=this.repeatAt;if(!this.demo||i<0||!this.events[i])return null;
   return {from:this.events[i].at,to:this.events[i+1]?.at??this.duration,label:this.events[i].label}},
  attention(){return this.live&&this.listening?this.signals.filter(x=>this.favorites.includes(x.label)).map(x=>x.label).join(' · '):''},
  shownHouse(){const q=this.chatFind.trim().toLowerCase();return this.houseEvents.filter(x=>(!this.zoneOnly||x.room===this.roomIndex)&&(!this.onlyWords||x.text)&&(!q||[this.chatTime(x),x.text,x.label,x.tone,x.name,this.mapNames[x.room]].join(' ').toLowerCase().includes(q)))},
  quality(){
   if(this.clips.length<2)return '';
   const scores=this.clips.map((s,i)=>Math.max(...this.clips.map((t,j)=>i===j?-1:cosine(s,t))));
   const min=Math.min(...scores);
   return min<.72?'样本 '+(scores.indexOf(min)+1)+' 与其余差异较大，建议重录':min>.9998?'样本几乎相同，建议换个距离再录':'样本间相似度最低 '+Math.round(Math.max(0,Math.min(1,min))*100)+'%'
  },
  cueIssues(){return this.cues.filter((c,i,all)=>!c.text.trim()||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||c.end>this.duration+.01||all.some((x,j)=>j<i&&x.kind===c.kind&&x.end>c.start&&c.end>x.start)).length}
 },
 watch:{
  tab(){this.repeatAt=-1;this.zoneOnly=false;this.revert=null},
  which(){this.repeatAt=-1},
  showingDemo(){this.zoneOnly=false},
  originalFile(){this.revert=null},
 },
 methods:{
  loopEvent(){if(this.practice){this.repeatAt=-1;return}this.repeatAt=Math.max(0,this.current);this.jump(this.practice.from)},
  starSound(label){
   const next=this.favorites.includes(label)?this.favorites.filter(n=>n!==label):[...this.favorites,label];
   try{if(this.account)this.accountSync({favorites:next});else storeData('favorite',next);this.favorites=next;this.toast(next.includes(label)?'识别到「'+label+'」时将突出显示':'已取消重点提示')}catch{this.toast('浏览器无法保存偏好')}
  },
  dayCSV(){
   eventCSV('声无界-'+(this.example?'示例-':'')+dateKey(this.chosenEvents[0].time),[['时间','声音','时长（秒）','电平（dBFS）','来源'],...this.chosenEvents.map(e=>[new Date(e.time).toLocaleString('zh-CN',{hour12:false}),e.label,+e.duration.toFixed(2),e.level,this.example?'示例':e.source||'本机'])])
  },
  zoneCSV(){eventCSV('家庭声场-'+(this.showingDemo?'演示':'记录'),[['时间','区域','声音','说话内容','语气参考','设备','说明'],...this.shownHouse.map(x=>[new Date(x.at*1000).toLocaleString('zh-CN',{hour12:false}),this.mapNames[x.room],x.label,x.text||'',x.tone||'',x.name,this.showingDemo?'演示':x.ambiguous?'待确认':'按设备区域估算'])])},
  cueCheckpoint(){this.revert={cues:this.cues.map(q=>({...q})),selected:this.selected,edited:this.edited,modified:this.modified}},
  undoCue(){if(!this.revert||this.job)return;this.pause();Object.assign(this,this.revert);this.revert=null;this.studioInfo='已恢复上一次操作前的字幕'},
  async importCaptions(e){
   const f=e.target.files[0],file=this.originalFile;e.target.value='';if(!f||this.job||!this.duration)return;
   if(f.size>2e6)return this.toast('请选择 2 MB 以内的 UTF-8 字幕');
   try{
    const rows=lensSubtitles(await f.text());if(file!==this.originalFile||this.job)return;
    if(!rows.length||rows.length>1500||rows.some(x=>x.text.includes('\uFFFD')))throw Error();
    const next=rows.filter(x=>x.start<this.duration).map(q=>{
     const bracket=q.text.match(/^\[(.+)\]$/s),emotion=q.text.match(/^（(平静|愉快|悲伤|生气|紧张|惊讶|反感)）/);
     return {...q,id:++nextID,end:Math.min(q.end,this.duration),kind:bracket?'sound':'voice',text:bracket?bracket[1]:q.text.slice(emotion?.[0].length||0),tone:emotion?.[1]||''}
    }).sort((a,b)=>a.start-b.start);
    if(!next.length)return this.toast('字幕时间超出影片范围');
    if(this.cues.length&&!confirm('用导入字幕替换当前字幕？可撤销一次。'))return;
    this.pause();this.cueCheckpoint();this.cues=next;this.edited=this.modified=true;this.chooseCue(next[0]);
    this.studioInfo='已导入 '+next.length+' 条字幕'+(rows.length>next.length?'，已跳过片长外的条目':'')
   }catch{this.toast('请使用 UTF-8 编码的 SRT 或 VTT，最多 1500 条')}
  }
 }
};
