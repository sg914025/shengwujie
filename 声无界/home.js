// 家庭声场 · 张轩博
const roomDefaults=['客厅','卧室','书房','厨房','玄关'];
let plan,watchHouse,previewTick,homeVersion=0,requestVersion=0;
const houseUI={
 data:()=>({
  rooms:readStore('rooms',roomDefaults.slice()),draftRooms:[],floorShape:readStore('shape',{side:0,depth:0,mirror:false}),draftShape:{},home:{running:false,ips:[],devices:[],events:[]},ipChoice:'',networkError:'',connecting:false,roomIndex:3,flatView:false,noGL:false,
  showingDemo:true,demoStart:Date.now(),demoStep:0,followHome:true,homeNow:Date.now(),demoPlaying:true,
  chatFocus:'',chatFind:'',onlyWords:false,reading:false,unread:0,
  demoCues:[[3,'说话声',.92,'开饭啦，今天有你爱吃的菜！','愉快'],[0,'说话声',.94,'好，我去拿碗筷。','平静'],[4,'敲门声',.92],[4,'说话声',.93,'您好，快递放门口了。','平静'],[0,'说话声',.89,'等一下，我来开门！','紧张'],[4,'开门声',.94],[2,'键盘声',.91],[3,'流水声',.88],[0,'说话声',.91,'今天大家都回来吃饭吗？','惊讶'],[3,'说话声',.95,'是呀，咱们等他们一起吃。','愉快']],
  demoSeq:10,demoTimes:[]
 }),
 computed:{
  houseEvents(){
   if(!this.showingDemo){
    const lines=this.home.lines||[];
    const sounds=this.home.events.filter(e=>!(/说话|交谈|人声|语音|讲话/.test(e.label)&&lines.some(l=>e.signals?.[l.device]&&e.at>=l.at-1&&e.at<=l.end+1.5)));
    return lines.concat(sounds).sort((a,b)=>b.at-a.at)
   }
   return Array.from({length:Math.min(100,this.demoSeq+1)},(_,i)=>{
    const seq=this.demoSeq-i,[room,label,score,text,tone]=this.demoCues[seq%this.demoCues.length];
    return {id:'sample'+seq,at:this.demoTimes[i]??(this.demoStart/1000-i*8),label,room,score,text,tone,name:'演示设备',ambiguous:false}
   })
  },
  chatRows(){return this.shownHouse.slice().reverse()},
  chatNewest(){return this.chatRows.at(-1)?.id},
  roomEvent(){return this.houseEvents.find(e=>e.id===this.chatFocus&&e.room===this.roomIndex)||this.houseEvents.find(e=>e.room===this.roomIndex)},
  liveZone(){const x=this.houseEvents[0];return x&&(this.showingDemo||this.homeNow/1000-x.at<7)?x.room:-1},
  onlineDevices(){return this.home.devices.filter(d=>d.online)},
  locText(){let x=this.roomEvent;if(!x)return '该房间暂无记录';if(this.showingDemo)return '模拟事件 · 未开启麦克风';if(x.text)return x.name+' · 语气由模型估计';return x.ambiguous?'相邻房间信号接近，位置待确认':Object.keys(x.signals).length>1?'综合多台设备的信号估算':'仅有单台设备报告，以设备所在区域标记'}
 },
 watch:{
  chatNewest(id,old){
   if(!id||!old||!this.reading){this.jumpChat();return}
   const pos=this.chatRows.findIndex(e=>e.id===old);
   this.unread+=pos<0?1:this.chatRows.length-1-pos
  },
  chatFind(){this.jumpChat()},onlyWords(){this.jumpChat()},zoneOnly(){this.jumpChat()},
  liveZone(){plan?.update(this.roomIndex,this.liveZone)},
  roomIndex(){
   if(this.measured&&this.levelView!==null&&roomLevel(this.built[this.roomIndex])!==this.levelView)this.viewLevel(roomLevel(this.built[this.roomIndex]));
   plan?.update(this.roomIndex,this.liveZone)
  }
 },
 methods:{
  selectZone(i){this.chatFocus='';this.roomIndex=i;this.followHome=false},
  chatSelect(e){this.selectZone(e.room);this.chatFocus=e.id},
  chatScroll(){let el=this.$refs.chat;if(!el)return;this.reading=el.scrollHeight-el.scrollTop-el.clientHeight>32;if(!this.reading)this.unread=0},
  jumpChat(){this.reading=false;this.unread=0;this.$nextTick(()=>{const el=this.$refs.chat;if(el)el.scrollTop=el.scrollHeight})},
  resetChat(){this.chatFind='';this.onlyWords=false;this.zoneOnly=false;this.chatFocus='';this.followHome=true;this.roomIndex=this.houseEvents[0]?.room??0;this.jumpChat()},
  clearChat(){if(confirm('清空本次家庭连接的全部声音和对话记录？')){this.resetChat();this.syncHome('clear')}},
  chatTime(e){const d=new Date(e.at*1000);return (d.toDateString()===new Date().toDateString()?'':(d.getMonth()+1)+'/'+d.getDate()+' ')+this.homeClock(e.at)},
  homeCmd(k){if(plan)this.flatView=plan.command(k)},
  homeClock(t){return new Date(t*1000).toLocaleTimeString('zh-CN',{hour12:false})},
  startHouse(){
   const v=++homeVersion;this.noGL=false;this.flatView=false;this.homeNow=Date.now();
   if(this.built.length){this.rooms=this.built.map(r=>r.name);this.showingDemo=false;if(this.roomIndex>=this.rooms.length)this.roomIndex=0}
   this.paintHouse();this.jumpChat();
   if(localService)this.syncHome('interfaces').then(()=>{if(v===homeVersion&&this.home.running)this.houseMode(false)});
   watchHouse=setInterval(()=>{this.homeNow=Date.now();if(localService&&!this.connecting)this.syncHome()},1300);
   previewTick=setInterval(()=>{if(this.showingDemo&&this.demoPlaying&&!this.reduced)this.nextHouse()},8000)
  },
  nextHouse(){this.demoTimes=[Date.now()/1000,...this.houseEvents.slice(0,99).map(e=>e.at)];this.demoSeq++;this.demoStep=this.demoSeq%this.demoCues.length;this.demoStart=Date.now();if(this.followHome)this.roomIndex=this.demoCues[this.demoStep][0]},
  endHouse(){this.chatFind='';this.onlyWords=false;this.chatFocus='';if(this.scanOpen){scanEpoch++;clearTimeout(scanWatch);miniView?.dispose();this.scanOpen=false}homeVersion++;clearInterval(watchHouse);clearInterval(previewTick);plan?.dispose();plan=null;this.pairOpen=false;this.connecting=false},
  houseMode(demo){this.showingDemo=demo;this.resetChat()},
  async syncHome(cmd='state',extra={}){
   const v=homeVersion,version=++requestVersion;
   if(!localService){this.networkError='请先启动电脑上的本机服务，再打开家庭声场。';return}
   const manual=cmd!=='state';if(manual)this.connecting=true;
   try{
    const r=await jsonApi('home',{cmd,...extra,pair:this.pairOpen});
    if(v!==homeVersion||version!==requestVersion)return;
    this.networkError='';this.home=r;
    if(!r.ips.includes(this.ipChoice))this.ipChoice=r.ip||r.ips[0]||'';
    if(r.running&&r.rooms&&cmd==='interfaces'&&!this.built.length)this.rooms=r.rooms;
    if(cmd==='start'||cmd==='stop')this.houseMode(false);
    if(!this.showingDemo&&this.followHome&&r.events.length)this.roomIndex=r.events[0].room
   }catch(e){if(v===homeVersion)this.networkError=e.message||'连接异常'}
   finally{if(manual&&v===homeVersion)this.connecting=false}
  },
  openPair(){this.pairOpen=true;this.$refs.pairDialog.showModal();this.syncHome('interfaces')},
  closePair(){this.pairOpen=false;this.$refs.pairDialog.close();delete this.home.url;delete this.home.qr},
  editRooms(){this.draftShape={...this.floorShape};this.draftRooms=this.rooms.slice();this.$refs.roomDialog.showModal()},
  resetRooms(){this.draftRooms=roomDefaults.slice();this.draftShape={side:0,depth:0,mirror:false}},
  async saveRooms(){
   const r=this.draftRooms.map(x=>x.trim());if(r.some(s=>!s)||new Set(r).size!==5)return this.toast('请填写五个不同的房间名');
   this.rooms=r;this.floorShape={...this.draftShape};plan?.layout(this.floorShape);try{storeData('rooms',r);storeData('shape',this.floorShape)}catch{}
   if(this.home.running)await this.syncHome('rooms',{rooms:r});this.$refs.roomDialog.close()
  },
  async copyPair(){try{await navigator.clipboard.writeText(this.home.url);this.$refs.urlField.select()}catch{this.$refs.urlField.select()}},
  async stopHouse(){if(confirm('关闭家庭连接并断开所有采集设备？本次家庭事件也会清空。'))await this.syncHome('stop')}
 }
}
