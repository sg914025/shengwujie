// 声无界 · 本地账号与模拟手表 · 张轩博
const profileUI={
 data:()=>({account:'',profileReady:false,authMode:'login',username:'',password:'',authInfo:'',syncInfo:'',authBusy:false,phoneCount:0,
   ticket:null,validUntil:0,leftSecs:0,watchOn:readStore('wrist',false),watchEvent:null,screenGlow:readStore('glow',false),glowing:false,
   wifiList:[],wifiIP:'',accountTab:'',timeNow:Date.now()}),
 computed:{
  currentMain(){return this.tab==='local'?'demo':['diary','learn'].includes(this.tab)?'me':this.tab},
  phoneTime(){return new Date(this.timeNow).toTimeString().slice(0,5)}
 },
 methods:{
  async accountAPI(cmd,data={}){
   const res=await fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json','X-Sound-Web':'2'},
    body:JSON.stringify({cmd,...(this.account?{name:this.account}:{}),...data})});
   let result;try{result=await res.json()}catch{throw Error('请重新启动声无界本地服务')}
   if(!res.ok){if(res.status===403&&this.account)this.useGuest();throw Error(result.error||'服务暂不可用')}
   return result
  },
  useGuest(){
   this.account='';this.phoneCount=0;this.ticket=null;this.watchEvent=null;this.summary='';this.example=false;this.filterDay='';
   this.entries=readStore('diary');this.saveDiary=readStore('opt',false);this.favorites=readStore('favorite');
   this._events.clear();this.syncInfo='';this.detailHour=null;this._pending={}
  },
  applyProfile(p){
   if(!p.name){this.useGuest();return}
   if(this.account!==p.name){this.summary='';this.example=false;this.detailHour=null;this.filterDay='';this.watchEvent=null}
   this.account=p.name;this.phoneCount=p.phones;
   if(!('saveDiary' in this._pending))this.saveDiary=p.saveDiary;
   if(!('favorites' in this._pending))this.favorites=p.favorites;
   const events=new Map(p.entries.map(e=>[e.id,e]));
   for(const [id,e] of this._events)events.set(id,e);
   this.entries=[...events.values()].sort((a,b)=>a.time-b.time);
   this.syncInfo='上次同步 '+new Date().toTimeString().slice(0,8)
  },
  async accountAction(cmd){
   if(this.authBusy)return;
   this.authInfo='';this.authBusy=true;
   try{
    while(this._syncing)await new Promise(done=>setTimeout(done,40));
    if(cmd==='invite'){
     this.ticket=await this.accountAPI(cmd,{ip:this.wifiIP});this.validUntil=Date.now()+120000;this.leftSecs=120
    }else if(cmd==='logout'){
     await this.accountAPI(cmd);this.useGuest();this.username='';this.authMode='login'
    }else{
     const p=await this.accountAPI(cmd,['login','register'].includes(cmd)?{name:this.username.trim(),password:this.password}:{});
     this.applyProfile(p);if(cmd==='revoke')this.ticket=null;
     if(p.name)this.loadIPs()
    }
   }catch(e){this.authInfo=e.message||'连接本地服务失败'}
   finally{this.authBusy=false;this.password='';this.profileReady=true}
  },
  async navigatorCopy(){try{await navigator.clipboard.writeText(this.ticket.url);this.toast('登录链接已复制，请勿分享给他人')}catch{this.toast('无法复制，请扫码登录')}},
  async loadIPs(){
   try{const v=await jsonApi('home',{cmd:'interfaces'});this.wifiList=v.ips;this.wifiIP=v.ip||v.ips[0]||''}catch{}
  },
  async accountSync(patch={}){
   if(!this.account)return;
   Object.assign(this._pending,patch);
   if(this._syncing||this.authBusy)return;
   this._syncing=true;
   const changes=this._pending;this._pending={};
   const events=Array.from(this._events.values()).slice(0,128).map(e=>({...e}));
   try{
    const previous=this.phoneCount,p=await this.accountAPI('sync',{...changes,events});
    if(p.phones>previous)this.ticket=null;
    for(const e of events)if(this._events.get(e.id)?.duration===e.duration)this._events.delete(e.id);
    this.applyProfile(p)
   }catch(e){if(this.account)this._pending={...changes,...this._pending};this.syncInfo='同步暂停 · '+e.message}
   finally{this._syncing=false}
  },
  diaryWrite(e){
   if(!this.account){storeData('diary',this.entries);return}
   if(!e.id)e.id=crypto.randomUUID();
   this._events.set(e.id,e)
  },
  wristAlert(label,demo=false){
   if(this.watchOn)this.watchEvent={label,demo,time:new Date().toTimeString().slice(0,8)};
   if(this.screenGlow&&!this.reduced&&!this.glowing&&Date.now()-(this._glowTime||0)>6000){
    this._glowTime=Date.now();this.glowing=true;setTimeout(()=>this.glowing=false,850)
   }
  },
  simulate(){
   this.wristAlert('门铃声',true);if(this.haptic)this.testTouch();
   this.toast('门铃测试 · '+(this.watchOn?'已发送到模拟手表':'模拟手表未连接')+(this.reduced&&this.screenGlow?' · 减少动态已开启':''))
  },
  setDevice(k){
   if(k==='wrist'){this.watchOn=!this.watchOn;this.watchEvent=null;storeData(k,this.watchOn)}
   else{this.screenGlow=!this.screenGlow;storeData(k,this.screenGlow)}
  }
 },
 mounted(){
  this._pending={};this._events=new Map();
  if(localService)this.accountAction('state');else this.profileReady=true;
  this._profileTimer=setInterval(()=>{
   this.timeNow=Date.now();
   if(this.ticket&&(this.leftSecs=Math.ceil((this.validUntil-this.timeNow)/1000))<=0)this.ticket=null;
   if(this.account&&(!document.hidden||this._events.size)&&this.timeNow-(this._synced||0)>4000){
    this._synced=this.timeNow;this.accountSync()
   }
  },1000)
 },
 beforeUnmount(){clearInterval(this._profileTimer)}
};
