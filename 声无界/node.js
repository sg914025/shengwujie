// 移动端 · 张轩博
const $=id=>document.getElementById(id),colors=['#67edcf'],nearestSound=()=>null;
let key=sessionStorage.getItem('homeKey'),active=false,level=-96,pending=null,last=0,loadingMic=false,epoch=0,busy=false,timer,paired=false;
let code=location.hash.slice(1).split('~')[0];
if(code)history.replaceState(null,'','/');
let ticket='',parts=[];
function resetWords(){ticket='';parts=[];$('status').textContent=''}
$('words').checked=false;
$('words').onchange=()=>{
 if($('words').checked&&!confirm('在场人员都同意后，再将短语音发送到配对电脑，显示原话和语气。确认开启？'))$('words').checked=false;
 resetWords();$('lines').textContent='';sync()
};
async function voice(e,pcm,rate){
 if(!active||!ticket||!$('words').checked)return;
 const talking=/说话|交谈|旁白|耳语|喊|语音|讲话/.test(e?.label||'');
 if(!talking&&!parts.length)return;
 const chunk=new Int16Array(15600);
 for(let i=0;i<chunk.length;i++)chunk[i]=Math.max(-32768,Math.min(32767,pcm[Math.floor(i*rate/16000)]*32768));
 parts.push(chunk);if(talking&&parts.length<7)return;
 const data=new Int16Array(parts.length*15600),t=ticket;
 parts.forEach((c,i)=>data.set(c,i*15600));parts=[];
 try{
  const r=await fetch('/caption',{method:'POST',headers:{'X-Home':'1','X-Device':key,'X-Caption':t},body:data});
  if(!r.ok)throw Error();
  if(ticket===t){$('status').textContent='本机对话 · 语气供参考';sync()}
 }catch{if(t===ticket)$('status').textContent='请检查电脑连接和语音模型。'}
}
function state(s){$('state').textContent=s}
function rooms(names){
 if([...$('room').options].map(x=>x.text).join('|')===names.join('|'))return;
 const sel=$('room').value||sessionStorage.getItem('myRoom')||'0';
 $('room').replaceChildren(...names.map((s,i)=>new Option(s,String(i))));$('room').value=Number(sel)<names.length?sel:'0'
}
function stop(note=''){
 resetWords();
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
function report(){return {key,active,caption:$('words').checked,room:+$('room').value,name:$('nick').value,level,event:pending}}
async function sync(){
 if(busy||!paired)return;busy=true;
 try{
 const data=report();pending=null;
 const r=await request('/sync',data);if(!paired)return;
 state('已连接');rooms(r.rooms);last=Date.now();
 if(data.caption&&$('words').checked&&data.room===+$('room').value){
  if(active&&ticket!==r.ticket){resetWords();ticket=r.ticket||''}
  $('lines').textContent=(r.lines||[]).map(x=>new Date(x.at*1000).toLocaleTimeString('zh-CN',{hour12:false})+'  '+r.rooms[x.room]+' · '+(x.tone||'语气未知')+'\n'+x.text).join('\n\n')
 }
 const x=r.latest?.[0];$('other').textContent=x?'家庭最近动态 · '+r.rooms[x.room]+'附近　'+x.label+(x.ambiguous?'（位置待确认）':''):''
 }catch(e){
 resetWords();
 if(e.message==='unpaired'){paired=false;$('lines').textContent='';sessionStorage.removeItem('homeKey');stop('连接已解除，请在主控端重新扫码。');state('未配对');clearInterval(timer)}
 else{state('正在重连');if(Date.now()-last>10000)stop('连接中断，已暂停麦克风。恢复连接后请重新开启。')}
 }finally{busy=false}
}
$('room').onchange=()=>{resetWords();sessionStorage.setItem('myRoom',$('room').value);pending=null;sync()};
$('nick').onchange=()=>{sessionStorage.setItem('myNick',$('nick').value);sync()};
$('nick').value=sessionStorage.getItem('myNick')||'我的手机';
$('start').onclick=async()=>{
 if(active||loadingMic){stop();sync();return}
 if(!navigator.mediaDevices?.getUserMedia){$('msg').textContent='浏览器未开放麦克风，请使用支持 HTTPS 的系统浏览器。';return}
 const run=++epoch;loadingMic=true;$('msg').textContent='正在准备本机识别模型…';$('start').textContent='取消准备';
 try{
 if(!await sensorStart((db,e,pcm,rate)=>{
  voice(e,pcm,rate);
  level=db;pending=e;$('level').value=db;$('db').textContent=db+' dBFS';$('event').textContent=e?e.label:'聆听中';sync()
 },()=>{stop('麦克风或识别已中断，请重新开启。');sync()}))return;
 if(run!==epoch)return;
 active=true;loadingMic=false;$('start').textContent='停止感知';$('msg').textContent='';$('event').textContent='聆听中';sync()
 }catch(e){if(run===epoch)stop(e.name==='NotAllowedError'?'请在浏览器允许麦克风权限。':'无法读取麦克风或识别模型，请重试。')}
};
$('exit').onclick=()=>{paired=false;$('lines').textContent='';stop();clearInterval(timer);sessionStorage.removeItem('homeKey');state('已退出');if(key)request('/sync',{key,exit:true}).catch(()=>{});key=null};
addEventListener('pagehide',()=>{stop();if(key)fetch('/sync',{method:'POST',headers:{'X-Home':'1'},body:JSON.stringify(report()),keepalive:true}).catch(()=>{})});
(async()=>{try{
 if(code){const r=await request('/pair',{code});key=r.key;sessionStorage.setItem('homeKey',key);rooms(r.rooms)}
 if(!key)throw Error('unpaired');
 paired=true;last=Date.now();await sync();if(!paired)return;
 $('start').disabled=false;timer=setInterval(sync,1900)
}catch{state('未连接');$('msg').textContent='请在电脑上刷新一次性二维码，再用系统浏览器扫码。'}})()
