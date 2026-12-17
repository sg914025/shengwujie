// 移动端 · 张轩博
const $=id=>document.getElementById(id),colors=['#67edcf'],nearestSound=()=>null;
let key=sessionStorage.getItem('homeKey'),active=false,level=-96,pending=null,last=0,loadingMic=false,epoch=0,busy=false,timer,paired=false;
let code=location.hash.slice(1).split('~')[0];
if(code)history.replaceState(null,'','/');
function state(s){$('state').textContent=s}
function rooms(names){
 if([...$('room').options].map(x=>x.text).join('|')===names.join('|'))return;
 const sel=$('room').value||sessionStorage.getItem('myRoom')||'0';
 $('room').replaceChildren(...names.map((s,i)=>new Option(s,String(i))));$('room').value=Number(sel)<names.length?sel:'0'
}
function stop(note=''){
 epoch++;active=loadingMic=false;level=-96;pending=null;sensorStop();
 $('start').textContent='开启声音感知';$('start').disabled=!paired;
 $('level').value=-96;$('event').textContent='等待声音';$('db').textContent='麦克风未开启';$('msg').textContent=note
}
async function request(path,body){
 const req=new AbortController(),timeout=setTimeout(()=>req.abort(),5200);
 try{
 const r=await fetch(path,{method:'POST',headers:{'X-Home':'1','Content-Type':'application/json'},body:JSON.stringify(body),signal:req.signal});
 if(r.status===403)throw Error('unpaired');if(!r.ok)throw Error('offline');return await r.json()
 }finally{clearTimeout(timeout)}
}
function report(){return {key,active,room:+$('room').value,name:$('nick').value,level,event:pending}}
async function sync(){
 if(busy||!paired)return;busy=true;
 try{
 const data=report();pending=null;
 const r=await request('/sync',data);if(!paired)return;
 state('已连接');rooms(r.rooms);last=Date.now();
 const x=r.latest?.[0];$('other').textContent=x?'家庭最近动态 · '+r.rooms[x.room]+'附近　'+x.label+(x.ambiguous?'（位置待确认）':''):''
 }catch(e){
 if(e.message==='unpaired'){paired=false;sessionStorage.removeItem('homeKey');stop('连接已解除，请在主控端重新扫码。');state('未配对');clearInterval(timer)}
 else{state('正在重连');if(Date.now()-last>10000)stop('连接中断，已暂停麦克风。恢复连接后请重新开启。')}
 }finally{busy=false}
}
$('room').onchange=()=>{sessionStorage.setItem('myRoom',$('room').value);pending=null;sync()};
$('nick').onchange=()=>{sessionStorage.setItem('myNick',$('nick').value);sync()};
$('nick').value=sessionStorage.getItem('myNick')||'我的手机';
$('start').onclick=async()=>{
 if(active||loadingMic){stop();sync();return}
 if(!navigator.mediaDevices?.getUserMedia){$('msg').textContent='浏览器未开放麦克风，请使用支持 HTTPS 的系统浏览器。';return}
 const run=++epoch;loadingMic=true;$('msg').textContent='正在准备本机识别模型…';$('start').textContent='取消准备';
 try{
 if(!await sensorStart((db,e)=>{
  level=db;pending=e;$('level').value=db;$('db').textContent=db+' dBFS';$('event').textContent=e?e.label:'聆听中';sync()
 },()=>{stop('麦克风或识别已中断，请重新开启。');sync()}))return;
 if(run!==epoch)return;
 active=true;loadingMic=false;$('start').textContent='停止感知';$('msg').textContent='';$('event').textContent='聆听中';sync()
 }catch(e){if(run===epoch)stop(e.name==='NotAllowedError'?'请在浏览器允许麦克风权限。':'无法读取麦克风或识别模型，请重试。')}
};
$('exit').onclick=()=>{paired=false;stop();clearInterval(timer);sessionStorage.removeItem('homeKey');state('已退出');if(key)request('/sync',{key,exit:true}).catch(()=>{});key=null};
addEventListener('pagehide',()=>{stop();if(key)fetch('/sync',{method:'POST',headers:{'X-Home':'1'},body:JSON.stringify(report()),keepalive:true}).catch(()=>{})});
(async()=>{try{
 if(code){const r=await request('/pair',{code});key=r.key;sessionStorage.setItem('homeKey',key);rooms(r.rooms)}
 if(!key)throw Error('unpaired');
 paired=true;last=Date.now();await sync();if(!paired)return;
 $('start').disabled=false;timer=setInterval(sync,1900)
}catch{state('未连接');$('msg').textContent='请在电脑上刷新一次性二维码，再用系统浏览器扫码。'}})()
