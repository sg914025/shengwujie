// 声无界 · 张轩博 · 规则边界的合成轨迹测试，不能作为真人准确率
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const s={};vm.createContext(s);
vm.runInContext(fs.readFileSync('声无界/sign-engine.js','utf8')+'\nthis.Sequence=SignSequence;this.words=signWords',s);
assert.equal(Object.keys(s.words).length,23);
assert.deepEqual([...s.signParse('您好，谢谢，再见！').list],['你好','谢谢','再见']);
assert.equal(s.signParse('我不喝水').missing,'不');
assert.equal(s.signParse('我不舒服').missing,'');
assert.equal(s.signParse('我爱你').list.length,1);
assert.equal(s.signParse('10').list[0],'十');
const seq=new s.Sequence();
function shape(pattern,thumb=false,x=.4,y=.6){
 const p=Array.from({length:21},()=>({x,y,z:0}));
 return {p,center:p[9],scale:.22,pattern,thumb,up:thumb,bend:.99,thumbReach:.9,spread:.55}
}
const good=shape('0000',true),hand=shape('1111',true),point=shape('1000');
assert.equal(seq.daily(good),'好');assert.equal(seq.daily(point),'你');assert.equal(seq.daily(hand),'');
seq.frames=[{h:point,word:'你'},{h:point,word:'你'},{h:good}];assert.equal(seq.daily(good),'你好');
seq.frames=[1,.56,.98,.58,.96].map(thumbReach=>({h:{...good,thumbReach}}));assert.equal(seq.daily(good),'谢谢');
seq.frames=[.25,.5,.2,.45].map(x=>({h:shape('1111',true,x)}));
assert.equal(seq.daily(hand),'再见');assert.equal(seq.daily(hand,hand),'');
seq.frames=seq.frames.map(f=>({...f,k:shape('1111',true,.85)}));
assert.equal(seq.daily(hand,hand),'不知道');
seq.clear();assert.equal(seq.daily(shape('1001',true)),'我爱你');
const pose=Array.from({length:33},()=>({x:.5,y:.33,visibility:1}));pose[11]={x:.25,y:.5,visibility:1};pose[12]={x:.75,y:.5,visibility:1};
assert.equal(seq.daily(shape('1111',true,.38,.33),shape('1111',true,.62,.33),pose,{smile:true}),'开心');
assert.equal(seq.daily(shape('1111',true,.62,.33),shape('1111',true,.65,.33),pose,{closed:true}),'睡觉');
assert.equal(seq.daily(shape('1000',false,.5,.6),null,pose),'我');
const flat=shape('1111',false,.45,.6);flat.p[0].x=.18;assert.equal(seq.daily(flat,null,pose),'不舒服');
const eat=shape('0000',false,.5,.44);eat.p[12].y=.33;assert.equal(seq.daily(eat,null,pose),'吃饭');
const drink=shape('0000',false,.5,.38);drink.spread=.98;assert.equal(seq.daily(drink,null,pose),'喝水');
const d=[point,shape('1100'),shape('1100',true),shape('1111'),hand,shape('0001',true),{...good,pinched:true},shape('1000',true),{...good,hook:true}];
d.forEach((item,i)=>assert.equal(s.signDigit(item),'一二三四五六七八九'[i]));
const cross=shape('1000');point.p[8].y-=.15;cross.p[8].x+=.15;
assert.equal(s.signDigit(point,cross),'十');
console.log('23 sign rules and phrase parsing passed');
