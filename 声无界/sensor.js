// 张轩博 · 单设备声音事件采集，原始波形只存在于当前页面。
let sensorEpoch=0,deviceInput=null,deviceAudio=null,deviceUnit=null;
function sensorStop(){
 sensorEpoch++;
 deviceInput?.getTracks().forEach(t=>t.stop());deviceInput=null;
 if(deviceUnit){deviceUnit.port?.close();deviceUnit.disconnect();deviceUnit=null}
 deviceAudio?.close().catch(()=>{});deviceAudio=null;moduleReady=null
}
async function sensorStart(onResult,onLoss){
 sensorStop();
 const id=sensorEpoch,ctx=deviceAudio=new AudioContext();
 await ctx.resume();
 const input=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,noiseSuppression:false,autoGainControl:false,echoCancellation:false}});
 if(id!==sensorEpoch){input.getTracks().forEach(t=>t.stop());return false}
 deviceInput=input;input.getAudioTracks()[0].onended=()=>{if(id===sensorEpoch)onLoss()};
 await loadAI();if(id!==sensorEpoch)return false;
 const size=Math.round(ctx.sampleRate*.975),samples=new Float32Array(size),node=ctx.createMediaStreamSource(input),silent=ctx.createGain();
 let off=0,base=-57;
 const unit=await sampler(ctx,a=>{
  if(id!==sensorEpoch)return;
  let i=0;
  while(i<a.length){
   const take=Math.min(a.length-i,size-off);samples.set(a.subarray(i,i+take),off);i+=take;off+=take;
   if(off===size){
    off=0;
    const level=Math.max(-96,Math.round(10*Math.log10(samples.reduce((s,v)=>s+v*v,0)/size||1e-10)));
    const snr=Math.max(0,level-base);
    base=Math.max(-76,base+(level-base)*(level<base?.35:.045));
    const windowCopy=samples.slice();
    recognize(samples,ctx.sampleRate,r=>{
     if(id!==sensorEpoch)return;
     if(!r)return onLoss();
     const label=r.label.replace(/^疑似/,'');
     const event=level>-72&&!['安静','声音不明确'].includes(label)?{label,score:r.score??.99,snr}:null;
     onResult(level,event,windowCopy,ctx.sampleRate)
    })
   }
  }
 });
 if(id!==sensorEpoch){unit.disconnect();return false}
 deviceUnit=unit;silent.gain.value=0;node.connect(unit);unit.connect(silent);silent.connect(ctx.destination);
 return true
}
