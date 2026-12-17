// 张轩博 · 手机 / 本机视频建模工作流
let scanWatch,miniView,scanEpoch=0,scanBusy=false,sendClip;
const scanCall=(cmd,body='{}',signal)=>api('scan/'+cmd,body,{},signal).then(r=>r.json());
const roomLevel=r=>r?.floor??1;
const validRoom=r=>!!r&&!!r.name.trim()&&r.width>=.8&&r.width<=30&&r.depth>=.8&&r.depth<=30&&r.height>=1.5&&r.height<=7&&Number.isFinite(r.x)&&Number.isFinite(r.z)&&Math.abs(r.x)<60&&Math.abs(r.z)<60&&Number.isInteger(roomLevel(r))&&Math.abs(roomLevel(r))<=30;
function collide(a,b){
 if(roomLevel(a)!==roomLevel(b))return false;
 const [w,d]=worldSize(a),[u,v]=worldSize(b);
 return Math.abs(a.x-b.x)<(u+w)/2-.02&&Math.abs(a.z-b.z)<(v+d)/2-.02
}
const scanning={
 data:()=>({
  drafts:[],draftIndex:0,levelView:null,stairs:[],omitted:[],built:readStore('built',[]),scanOpen:false,scanPage:'source',scanError:'',scanState:{},scanLink:null,scanRoom:null,editAt:-1,placing:'right',relativeTo:0,roomStyle:'blue',miniStyle:'blue',miniError:false,keepScale:true,scanSample:false,savingScan:false
 }),
 computed:{
  measured(){return !this.showingDemo&&this.built.length>0},
  mapNames(){return this.showingDemo&&this.built.length?roomDefaults:this.rooms},
  levels(){return [...new Set(this.built.map(roomLevel))].sort((a,b)=>a-b)},
  scanValid(){return this.editAt>=0?validRoom(this.scanRoom):this.drafts.length>0&&this.drafts.every(validRoom)},
  modelList(){return this.editAt<0?[...this.built,...this.drafts]:this.built.map((x,i)=>i===this.editAt?this.scanRoom:x)},
  modelArea(){return this.built.reduce((s,r)=>s+r.width*r.depth,0).toFixed(1)},
  roomOverlap(){return this.scanValid&&this.modelList.some((a,i,list)=>list.slice(i+1).some(b=>collide(a,b)))},
  scanSeconds(){return Math.max(0,Math.floor((this.scanLink?.until||0)-this.homeNow/1000))}
 },
 watch:{measured(){if(this.tab==='home')this.$nextTick(()=>this.paintHouse())}},
 methods:{
  viewLevel(floor){
   this.levelView=floor;plan?.level?.(floor);
   if(floor!==null&&roomLevel(this.built[this.roomIndex])!==floor)this.selectZone(this.built.findIndex(r=>roomLevel(r)===floor))
  },
  paintHouse(){
   this.levelView=null;
   if(!this.$refs.houseCanvas)return;
   plan?.dispose();plan=null;this.noGL=false;this.flatView=false;this.roomStyle='blue';
   try{
    plan=this.measured?buildRooms(this.$refs.houseCanvas,this.$refs.housePins,this.built,i=>this.selectZone(i)):apartment(this.$refs.houseCanvas,this.$refs.housePins,i=>this.selectZone(i),this.floorShape);
    plan.update(this.roomIndex,this.liveZone)
   }catch(e){this.noGL=true;console.warn(e.message)}
  },
  exportBuilt(){exportRooms(this.built)},
  async openScan(){
   this.drafts=[];this.omitted=[];this.stairs=[];this.scanPage='source';this.scanOpen=true;this.scanError='';this.scanRoom=null;this.scanLink=null;this.editAt=-1;this.$refs.scanBox.showModal();
   if(!localService){this.scanError='请双击「启动声无界.cmd」使用视频建模。';return}
   const n=++scanEpoch;
   try{const state=await scanCall('status');if(n===scanEpoch&&['ready','running','receiving'].includes(state.status))this.checkScan(state)}
   catch{this.scanError='请重启声无界，确认 Django 建模服务已启动。'}
  },
  async newCode(){
   if(scanBusy)return;
   const id=scanEpoch;scanBusy=true;this.scanError='';
   try{
    if(!this.home.running){
     await this.syncHome('start',{ip:this.ipChoice,rooms:this.rooms});
     if(!this.home.running)throw Error(this.networkError||'请连接 WiFi 并检查地址')
    }
    if(id!==scanEpoch)return;
    const link=await scanCall('invite');
    if(id!==scanEpoch){await scanCall('revoke');return}
    this.scanLink=link;this.scanPage='phone';this.pollScan()
   }catch(e){this.scanError=e.message}finally{scanBusy=false}
  },
  async runVideo(f){
   if(scanBusy||!this.scanOpen||!f)return;
   if(f!=='sample'&&f.size>450*1024*1024){this.scanError='视频超过 450 MiB，请剪短或降低分辨率。';return}
   if(!localService){this.scanError='请通过启动脚本打开本机服务。';return}
   const id=++scanEpoch;scanBusy=true;clearTimeout(scanWatch);
   this.scanPage='run';this.scanError='';this.scanState={stage:'读取视频',progress:1};
   sendClip=new AbortController();
   try{await scanCall(f==='sample'?'sample':'upload',f==='sample'?'{}':f,sendClip.signal);if(id===scanEpoch)this.pollScan()}
   catch(e){if(id===scanEpoch){this.scanPage='source';this.scanError=e.message}}
   finally{scanBusy=false;sendClip=null}
  },
  pollScan(){
   clearTimeout(scanWatch);const n=scanEpoch;
   scanWatch=setTimeout(async()=>{
    try{const state=await scanCall('status');if(n===scanEpoch)this.checkScan(state)}
    catch{if(n===scanEpoch){this.scanError='暂时无法读取进度，正在重连。';this.pollScan()}}
   },800)
  },
  checkScan(s){
   this.scanError='';this.scanState=s;
   if(s.status==='error'){this.scanPage='source';this.scanError=s.error;return}
   if(s.status==='ready'){
    this.scanPage='review';this.scanSample=s.sample;this.scanLink=null;this.keepScale=true;this.editAt=-1;
    const clips=s.result.rooms||[s.result], used=new Set(this.built.map(r=>r.name));
    this.stairs=s.result.events||[];this.omitted=s.result.skipped||[];
    let serial=1;
    this.drafts=clips.map(r=>{
      let name;
      do{name='房间 '+serial++}while(used.has(name));used.add(name);
      return {x:0,z:0,turns:0,floor:1,...r,name,ratio:r.depth/r.width,sample:s.sample,
       uid:crypto.randomUUID(),side:r.side||'right'}
    });
    this.relativeTo=Math.max(0,this.built.length-1);this.draftIndex=0;this.scanRoom=this.drafts[0];
    this.arrange();this.pickDraft(0);return
   }
   if(s.status==='idle'&&!s.until){this.scanLink=null;this.scanPage='source';return}
   if(s.status!=='idle')this.scanPage='run';
   this.pollScan()
  },
  arrange(){
    // 过渡段的朝向只作布置建议，楼梯预留的间距用于示意。
    this.drafts.forEach((r,i)=>{
      const a=i?this.drafts[i-1]:this.built[this.relativeTo];
      if(!a||r.side==='manual')return;
      const [w,d]=worldSize(r),[aw,ad]=worldSize(a),gap=roomLevel(a)===roomLevel(r)?0:3.75;
      r.x=+(a.x+({left:-1,right:1}[r.side]||0)*((w+aw)/2+gap)).toFixed(3);
      r.z=+(a.z+({back:-1,front:1}[r.side]||0)*((d+ad)/2+gap)).toFixed(3);
      r.stairFrom=i&&gap?a.uid:null
    })
  },
  pickDraft(i){
    this.draftIndex=i;this.scanRoom=this.drafts[i];this.placing=this.scanRoom.side;
    this.scanError='';this.keepScale=true;this.scanRoom.ratio=this.scanRoom.depth/this.scanRoom.width;this.previewScan()
  },
  correctStairs(){
    for(const r of this.drafts){
      r.floor=1+this.stairs.filter(e=>e.end<r.start).reduce((a,e)=>a+(e.kind==='up'?1:e.kind==='down'?-1:0),0)
    }
    this.arrange();this.previewScan()
  },
  async cancelScan(close=false,saved=false){
   if(!saved&&this.scanPage==='run'&&!confirm('取消本次建模并删除临时视频？'))return;
   if(!saved&&this.scanPage==='review'&&this.editAt<0&&!confirm('放弃本次生成的全部房间？'))return;
   scanEpoch++;clearTimeout(scanWatch);sendClip?.abort();miniView?.dispose();miniView=null;
   const action=this.scanPage==='phone'?'revoke':this.scanPage==='run'||(this.scanPage==='review'&&this.editAt<0)?'cancel':'';
   if(action&&localService)await scanCall(action).catch(()=>{});
   this.drafts=[];this.stairs=[];this.omitted=[];this.scanState={};this.scanPage='source';this.scanRoom=null;this.scanLink=null;this.editAt=-1;this.scanError='';
   if(close){this.scanOpen=false;this.$refs.scanBox?.close()}
  },
  editBuilt(i){
   this.drafts=[];this.stairs=[];this.omitted=[];this.scanRoom={floor:1,...this.built[i]};this.editAt=i;this.scanPage='review';this.scanOpen=true;this.scanError='';this.placing='manual';this.keepScale=false;this.scanSample=this.scanRoom.sample;
   this.$refs.scanBox.showModal();this.previewScan()
  },
  previewScan(){
   this.$nextTick(()=>{
    if(!this.scanValid||!this.$refs.scanCanvas)return;
    miniView?.dispose();this.miniError=false;this.miniStyle='blue';
    try{miniView=buildRooms(this.$refs.scanCanvas,null,this.modelList);miniView.update(this.editAt<0?this.built.length+this.draftIndex:this.editAt,-1)}
    catch{this.miniError=true}
   })
  },
  previewCommand(k){miniView?.command(k)},
  positionScan(){
    this.scanError='';
    if(this.editAt<0){this.scanRoom.side=this.placing;this.arrange()}
    this.previewScan()
  },
  sizeScan(axis){
    const r=this.scanRoom,other=axis==='width'?'depth':'width';
    if(this.keepScale&&r[axis]>0)r[other]=+(r[axis]*r.ratio**(axis==='width'?1:-1)).toFixed(2);
    this.positionScan()
  },
  async persistPlan(list,index){
   const names=list.length?list.map(r=>r.name):readStore('beforeScan',roomDefaults.slice());
   try{
    if(!this.built.length&&list.length)storeData('beforeScan',this.rooms.slice());
    storeData('built',list);storeData('rooms',names)
   }catch{this.scanError='浏览器空间不足，请先清理不需要的已保存房间。';return false}
   const changeMode=this.measured!==(list.length>0);this.built=list;this.rooms=names;this.showingDemo=false;this.roomIndex=Math.max(0,index);this.followHome=false;
   if(this.home.running)await this.syncHome('rooms',{rooms:names});
   await this.$nextTick();if(!changeMode)this.paintHouse();return true
  },
  async saveScan(){
    if(this.savingScan||!this.scanValid)return;
    const r=this.scanRoom;r.name=r.name.trim();
    if(this.modelList.length>12){this.scanError='当前最多保存 12 个房间。';return}
    if(this.roomOverlap){this.scanError='房间存在重叠，请调整相对位置。';return}
    if(new Set(this.modelList.map(x=>x.name.trim())).size!==this.modelList.length){this.scanError='请为房间设置不同名称。';return}
    this.savingScan=true;
    try{
     const idx=this.editAt<0?this.built.length:this.editAt;
     if(await this.persistPlan(this.modelList.map(x=>({...x,name:x.name.trim()})),idx)){
      await this.cancelScan(true,true);this.toast('已保存到我的家，可按房间查看')
     }
    }finally{this.savingScan=false}
  },
  async removeScan(){
   if(this.editAt<0||!confirm('从此浏览器删除该房间和它的彩色点云？'))return;
   if(await this.persistPlan(this.built.filter((_,i)=>i!==this.editAt),0))await this.cancelScan(true,true)
  }
 }
}
