// 家庭声场 · 张轩博
const roomDefaults=['客厅','卧室','书房','厨房','玄关'];
let plan,watchHouse,previewTick,homeVersion=0,requestVersion=0;
const houseUI={
 data:()=>({
  rooms:readStore('rooms',roomDefaults.slice()),draftRooms:[],floorShape:readStore('shape',{side:0,depth:0,mirror:false}),draftShape:{},home:{running:false,ips:[],devices:[],events:[]},ipChoice:'',networkError:'',connecting:false,roomIndex:4,flatView:false,noGL:false,
  showingDemo:true,demoStart:Date.now(),demoStep:0,followHome:true,homeNow:Date.now(),demoPlaying:true,
  demoCues:[[4,'敲门声',.92],[3,'流水声',.88],[0,'说话声',.94],[2,'键盘声',.86],[1,'闹钟声',.91]],pairOpen:false
 }),
 computed:{
  houseEvents(){
   if(!this.showingDemo)return this.home.events;
   return Array.from({length:5},(_,i)=>{
    const [room,label,score]=this.demoCues[(this.demoStep+5-i)%5];
    return {at:this.demoStart/1000-i*8,label,room,score,name:'演示设备',ambiguous:false}
   })
  },
  roomEvent(){return this.houseEvents.find(e=>e.room===this.roomIndex)},
  liveZone(){const x=this.houseEvents[0];return x&&(this.showingDemo||this.homeNow/1000-x.at<7)?x.room:-1},
  onlineDevices(){return this.home.devices.filter(d=>d.online)},
  locText(){let x=this.roomEvent;if(!x)return '该房间暂无记录';if(this.showingDemo)return '模拟事件 · 未开启麦克风';return x.ambiguous?'相邻房间信号接近，位置待确认':Object.keys(x.signals).length>1?'综合多台设备的信号估算':'仅有单台设备报告，以设备所在区域标记'}
 },
 watch:{
  liveZone(){plan?.update(this.roomIndex,this.liveZone)},
  roomIndex(){
   if(this.measured&&this.levelView!==null&&roomLevel(this.built[this.roomIndex])!==this.levelView)this.viewLevel(roomLevel(this.built[this.roomIndex]));
   plan?.update(this.roomIndex,this.liveZone)
  }
 },
 methods:{
  selectZone(i){this.roomIndex=i;this.followHome=false},
  homeCmd(k){if(plan)this.flatView=plan.command(k)},
  homeClock(t){return new Date(t*1000).toLocaleTimeString('zh-CN',{hour12:false})},
  startHouse(){
   const v=++homeVersion;this.noGL=false;this.flatView=false;this.homeNow=Date.now();
   if(this.built.length){this.rooms=this.built.map(r=>r.name);this.showingDemo=false;if(this.roomIndex>=this.rooms.length)this.roomIndex=0}
   this.paintHouse();
   if(localService)this.syncHome('interfaces').then(()=>{if(v===homeVersion&&this.home.running)this.houseMode(false)});
   watchHouse=setInterval(()=>{this.homeNow=Date.now();if(localService&&!this.connecting)this.syncHome()},1300);
   previewTick=setInterval(()=>{if(this.showingDemo&&this.demoPlaying&&!this.reduced)this.nextHouse()},8000)
  },
  nextHouse(){this.demoStep=(this.demoStep+1)%5;this.demoStart=Date.now();this.followHome=true;this.roomIndex=this.demoCues[this.demoStep][0]},
  endHouse(){if(this.scanOpen){scanEpoch++;clearTimeout(scanWatch);miniView?.dispose();this.scanOpen=false}homeVersion++;clearInterval(watchHouse);clearInterval(previewTick);plan?.dispose();plan=null;this.pairOpen=false;this.connecting=false},
  houseMode(demo){this.showingDemo=demo;this.followHome=true;this.roomIndex=this.houseEvents[0]?.room??0},
  async syncHome(cmd='state',extra={}){
   const v=homeVersion,version=++requestVersion;
   if(!localService){this.networkError='请通过启动声无界.cmd 打开 Django 主控';return}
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
