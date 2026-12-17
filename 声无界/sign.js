// 声无界 · 面对面交流 · 张轩博
function newDialogue(){return {messages:[],parts:[],next:0,draft:'',otherDraft:'',numbers:false}}
const SignRoom={
 props:['state','recording','reading','notice','android','embedded'],emits:['listen','stop','read','notify','lens'],
 data(){return {clipModel:'m2etp',autoFrame:true,fullSign:false,clipCapture:false,clipBusy:false,clipProgress:0,clipChoices:[],clipInfo:'',proposal:'',rewording:false,group:this.state.numbers?1:0,bank:loadSigns(),paused:false,fixing:-1,correction:'',teaching:false,training:false,meaning:'',samples:[],trainNote:'',removing:'',
  dict:signingGuide,source:'你好',sequence:voiceSignPlan('你好'),waiting:[],fromMic:false,miss:'',index:0,progress:.68,playing:false,rate:1,
  current:'',hold:0,active:false,pending:false,mirror:true,bones:true,handCount:0,body:false,
  error3d:false,recognizing:false,loading:false,partial:'',flip:false,big:false,other:false,editing:null,savedDraft:'',aiMessage:'',drawer:'',wide:false,
  visor:false,scene:false,sheet:'',rightActor:false,clockText:'',caption:null,point:null,track:'',demo:true,hiddenActor:false,clearCheck:false
 }},
 watch:{index(){this.followStep()},sequence(){this.followStep()},parts:{deep:true,handler(){this.proposal=''}}},
 computed:{
  parts(){return this.state.parts},
  numbers(){return this.state.numbers},
  draft:{get(){return this.other?this.state.otherDraft:this.state.draft},set(t){this.state[this.other?'otherDraft':'draft']=t}},
  step(){return this.sequence[this.index]},
  word(){return this.step?.word||''},
  unfinished(){return this.fromMic&&!this.error3d&&this.step&&(this.index<this.sequence.length-1||this.progress<1)},
  inSync(){return !this.demo&&!this.error3d&&!this.miss&&this.step&&this.displayText===this.source},
  choices(){return Object.keys(this.dict).filter(w=>signNumbers.includes(w)===this.numbers)},
  phrases(){return this.$root.quick||['请慢一点','麻烦再说一遍。','可以打字告诉我吗？','好，谢谢！']},
  prompt(){
   if(this.notice)return this.notice;
   if(this.clipCapture||this.clipBusy)return this.clipInfo;
   if(this.pending)return '正在打开相机…';
   if(this.loading)return '正在加载本机手语模型…';
   if(this.recognizing&&this.teaching)return '个人手语只在本机学习，退出采集可返回识别';
   if(this.recognizing&&(this.paused||this.fixing>=0))return '收词已暂停';
   if(this.recognizing&&this.group===2)return '每个动作结束后放下手，识别个人词库';
   if(this.recognizing)return this.handCount?(this.current?this.dict[this.current]:this.body?'做完动作请稍作停留':'请让上半身和双手入镜'):'请把手举到胸前，完整露出手指';
   if(this.recording)return '正在聆听 · 停顿后自动演示手语，未收录部分显示原文';
   if(this.active)return this.track||'点选画面，让字幕跟随该位置';
   return this.android?'取景在本机处理，系统语音可能联网。':'取景在本机处理，请先征得对方同意。'
  },
  displayText(){return this.unfinished?this.caption.text:this.partial||this.caption?.text||''},
  captionStyle(){
   if(!this.point||this.flip)return {};
   return {left:'clamp(30%, '+this.point.x+'%, 70%)',top:Math.min(75,Math.max(28,this.point.y+(this.point.y>62?-16:15)))+'%',bottom:'auto',transform:'translate(-50%,-50%)',maxWidth:'58%'}
  }
 },
 template:`
 <div class="duet" :class="{wide,hasVideo:active,visor,vsScene:scene,vsRight:rightActor,vsNoActor:hiddenActor||miss||error3d}" :data-sheet="sheet" :role="visor?'dialog':null" :aria-modal="visor?'true':null" :aria-label="visor?'AR 眼镜交流':null">
  <div class="duetTitle" v-if="embedded"><h1>面对面交流</h1><button class="vsPreview" @click="enterVisor(false)"><i-c n="Lens"></i-c>预览 HUD</button><span role="status">{{prompt}}</span></div>
  <div class="duetGrid">
   <div class="duetLeft">
    <div class="duetFrame" ref="frame" @click="anchor">
     <video ref="video" autoplay muted playsinline :class="{mirrored:mirror}" v-show="active"></video>
     <canvas ref="bones" class="duetBones" v-show="active&&recognizing&&bones"></canvas>
     <canvas ref="model" class="duetActor" :class="{pip:active}" aria-label="三维手语示范" v-show="!error3d&&!miss&&(!(active||visor)||!hiddenActor)"></canvas>
     <template v-if="visor">
      <div class="vsGlass" aria-hidden="true">
       <svg class="vsRail" viewBox="0 0 1000 64" preserveAspectRatio="none"><path d="M0 4H242L269 30H422L436 44H564L578 30H731L758 4H1000"/><path d="M294 36H417L432 51H568L583 36H706"/><path d="M480 44L500 59L520 44"/></svg>
       <i class="vsTicks"></i><i class="vsTicks"></i><i class="vsCorner"></i><i class="vsCorner"></i>
       <div v-if="!point&&active" class="vsAim"></div>
      </div>
      <div class="vsTop" @click.stop>
       <div class="vsIdentity">
        <svg viewBox="0 0 48 28" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2.4" aria-hidden="true"><path d="M2 6l6-3h32l6 3-3 13-5 5h-7l-5-7h-4l-5 7h-7l-5-5z"/><path d="M9 10h11m8 0h11"/></svg>
        <strong>AR 交流</strong><span class="vsTime">{{clockText}}</span>
       </div>
       <div class="vsTopActions">
        <button v-if="point" @click="resetPoint" aria-label="取消跟随" title="取消跟随"><i-c n="RotateCcw"></i-c></button>
        <button v-if="active" @click="flipCamera" :disabled="clipCapture" aria-label="切换镜头" title="切换镜头"><i-c n="RotateCw"></i-c></button>
        <button @click="hudCamera" :disabled="pending||clipCapture" :aria-pressed="active" :aria-label="active?'关闭取景':'开启取景'" :title="active?'关闭取景':'开启取景'"><i-c :n="active?'EyeOff':'Camera'"></i-c><span>{{active?'关闭取景':'开启取景'}}</span></button>
        <button @click="showSheet('tools')" aria-label="视野设置" title="视野设置" :aria-expanded="sheet==='tools'"><i-c n="SlidersHorizontal"></i-c></button>
        <button ref="visorExit" @click="exitVisor" aria-label="退出 AR 眼镜" title="退出 AR 眼镜"><i-c n="X"></i-c></button>
       </div>
      </div>
      <div class="vsSignals" @click.stop role="status">
       <span :class="{live:active}"><i></i>{{pending?'正在连接':active?(mirror?'前置取景':'后置取景'):scene?'示例画面':'相机已关'}}</span>
       <span :class="{live:recording}"><i-c :n="recording?'AudioLines':'MicOff'"></i-c>{{recording?'正在聆听':'麦克风已关'}}</span>
       <button v-if="reading" @click="$emit('stop')"><i-c n="Square"></i-c>停止朗读</button>
      </div>
      <div class="vsNotice" v-if="notice||track||clipCapture||clipBusy||loading" role="status">{{notice||track||prompt}}</div>
      <button v-if="!error3d&&!miss&&!hiddenActor" class="vsSigner" @click.stop="showSheet('actor')" aria-label="数字人播放控制">
       <span><i-c n="Hand"></i-c>{{word||'原文'}}<small v-if="sequence.length>1">{{index+1}} / {{sequence.length}}</small></span>
       <i><b :style="{width:((index+progress)/sequence.length*100)+'%'}"></b></i>
      </button>
      <button class="vsRestore" aria-label="显示数字人" v-if="hiddenActor&&!miss&&!error3d" @click.stop="hiddenActor=false"><i-c n="Hand"></i-c>显示数字人</button>
      <div class="vsStart" v-if="!displayText&&!notice&&!error3d&&!sheet" @click.stop>
       <span>{{pending?'正在打开相机…':recording?'正在聆听，请说话…':recognizing?prompt:'点「语音转手语」听对方说话'}}</span>
       <button v-if="!recording&&!pending" @click="tryVisor"><i-c n="Play"></i-c>试播一句</button>
      </div>
      <button v-if="(recognizing||loading||parts.length)&&sheet!=='sign'&&!fullSign" class="vsCandidate" @click.stop="showSheet('sign')"><i-c n="Hand"></i-c>{{parts.length?parts.join(' · '):paused?'已暂停':current||'等待手势'}}<i-c n="ChevronRight"></i-c></button>
      <button v-if="fullSign&&sheet!=='clip'" class="vsCandidate" @click.stop="showSheet('clip')"><i-c n="ScanLine"></i-c>{{clipCapture?'录制中':clipBusy?'正在识别':'整句识别'}}<i-c n="ChevronRight"></i-c></button>
     </template>
     <div class="duetHud" v-else @click.stop>
      <span><i-c :n="active?'Camera':'Hand'"></i-c>{{active?(recognizing?'手语识别':'AR 取景'):error3d||miss||!word?'原文字幕':demo?'手语示范 · '+word:word}}<small v-if="sequence.length>1&&!miss&&!active">{{index+1}} / {{sequence.length}}</small></span>
      <div>
       <button v-if="active" @click="flipCamera" aria-label="切换镜头" title="切换镜头"><i-c n="RotateCw"></i-c></button>
       <button v-if="point" @click="resetPoint" aria-label="取消跟随"><i-c n="RotateCcw"></i-c></button>
       <button v-if="active" @click="hiddenActor=!hiddenActor" :aria-pressed="!hiddenActor" aria-label="显示数字人" title="显示数字人"><i-c n="Hand"></i-c></button>
       <button @click="big=!big" :aria-pressed="big" aria-label="放大字幕" title="放大字幕">Aa</button>
       <button @click="flip=!flip" :aria-pressed="flip" aria-label="翻转给对方看" title="翻转给对方看"><i-c n="FlipVertical2"></i-c></button>
       <button v-if="active&&!wide" @click="stopCamera" aria-label="关闭取景" title="关闭取景"><i-c n="EyeOff"></i-c></button>
       
       <button @click="wide=!wide" :aria-label="wide?'退出沉浸观看':'沉浸观看'"><i-c :n="wide?'Minimize':'Maximize'"></i-c></button>
      </div>
     </div>
     <div v-if="point" class="arTarget" :style="{left:point.x+'%',top:point.y+'%'}"></div>
     <div v-if="displayText" ref="subtitle" class="duetCaption" :class="{flipped:flip,big,center:!active&&(miss||error3d)}" :style="captionStyle" role="status">
      <small>{{partial&&!unfinished?'对方正在说':caption?.who}}<span v-if="(!partial||unfinished)&&caption?.tone&&$root.toneEnabled"> · {{caption.tone}}</span><span v-if="inSync"> · {{word?'手语演示':'此处看字幕'}}</span></small>
      <template v-if="inSync">{{source.slice(0,step.from)}}<mark :class="{literal:!word}">{{source.slice(step.from,step.to)}}</mark>{{source.slice(step.to)}}</template><template v-else>{{displayText}}</template>
     </div>
     <button v-if="waiting.length" class="voiceCatch" @click.stop="latest">待播 {{waiting.length}} 句 · 跳到最新</button>
     <div v-if="error3d&&!displayText" class="duetFallback">此设备暂时无法显示数字人，仍可使用文字交流。</div>
     <div v-if="wide" class="widePrompt">{{prompt}}</div>
    </div>
    <div class="duetTransport" v-if="!error3d" :class="{unavailable:!!miss}">
     <div v-if="visor" class="vsSheetHead"><strong>数字人手语</strong><button @click="showSheet('')" aria-label="收起播放控制"><i-c n="X"></i-c></button></div>
     <div class="vsInline" v-if="visor&&displayText"><b>{{caption?.who}}</b>{{displayText}}</div>
     <div v-if="miss" class="duetMiss"><i-c n="Captions"></i-c>本句仅显示字幕，已保留原文</div>
     <template v-else>
      <div class="voiceSteps" v-if="!demo" ref="steps" aria-label="手语分段">
       <button v-for="(s,i) in sequence" :key="i" @click="jump(i)" :aria-current="index===i?'step':null" :class="{literal:!s.word}" :title="s.word?dict[s.word]:'保留原文 · '+s.text"><i-c v-if="!s.word" n="Captions"></i-c><span>{{s.word||s.text}}</span></button>
      </div>
      <div class="duetGuide" v-else>{{dict[word]}}</div>
      <div class="duetSeek"><button @click="playPause" :aria-label="playing?'暂停手语':'播放手语'"><i-c :n="playing?'Pause':'Play'"></i-c></button>
       <button @click="restart" aria-label="重播手语"><i-c n="RotateCcw"></i-c></button>
       <input type="range" :max="sequence.length" step=".001" :value="index+progress" aria-label="手语进度" @input="scrub">
       <button @click="speed" aria-label="手语速度">{{rate}}×</button>
      </div>
     </template>
    </div>
    <div class="duetActions">
     <button class="voiceKey" @click="listen" :aria-pressed="recording"><i-c :n="recording?'Square':'Mic'"></i-c>{{recording?'停止聆听':'语音转手语'}}</button>
     <button @click="visor?hudSign():toggleRecognition()" :disabled="pending" :aria-pressed="recognizing||loading" :class="{chosen:sheet==='sign'}"><i-c n="Hand"></i-c>{{!visor&&(recognizing||loading)?'停止识别':'连续手语'}}</button>
     <button v-if="!visor" class="vsEnter" @click="enterVisor(true)" :disabled="pending"><i-c n="Lens"></i-c>AR 眼镜</button>
     <template v-else>
      <button @click="hudClip" :aria-expanded="sheet==='clip'" :class="{chosen:sheet==='clip'}"><i-c n="ScanLine"></i-c>整句识别</button>
      <button @click="showSheet('reply')" :aria-expanded="sheet==='reply'" :class="{chosen:sheet==='reply'}"><i-c n="Keyboard"></i-c>回复<i v-if="draft.trim()" class="vsDot"></i></button>
      <button @click="showSheet('log')" :aria-expanded="sheet==='log'" :class="{chosen:sheet==='log'}"><i-c n="MessagesSquare"></i-c>记录<small v-if="state.messages.length">{{state.messages.length}}</small></button>
     </template>
    </div>
    <div class="duetStatus" role="status">{{prompt}}</div>
   </div>
   <div class="duetRight">
    <div class="vsSheetHead" v-if="visor">
     <strong>{{({tools:'视野设置',reply:'回复',log:'对话记录',clip:'整句识别',sign:'连续手语'})[sheet]}}</strong>
     <button ref="sheetClose" @click="showSheet('')" aria-label="收起面板"><i-c n="X"></i-c></button>
    </div>
    <div class="vsInline" v-if="visor&&displayText&&sheet!=='log'"><b>{{partial&&!unfinished?'正在说':caption?.who}}</b>{{displayText}}</div>
    <div v-if="visor&&sheet==='tools'" class="vsTools">
     <button @click="big=!big" :aria-pressed="big"><i-c n="Captions"></i-c>放大字幕</button>
     <button @click="flip=!flip" :aria-pressed="flip"><i-c n="FlipVertical2"></i-c>翻转字幕</button>
     <button @click="hiddenActor=!hiddenActor" :disabled="error3d" :aria-pressed="!hiddenActor"><i-c n="Hand"></i-c>显示数字人</button>
     <button @click="rightActor=!rightActor" :disabled="hiddenActor||error3d"><i-c n="PanelRight"></i-c>移至{{rightActor?'左':'右'}}侧</button>
     <button v-if="!android" @click="$root.toggleTones()" :aria-pressed="$root.toneEnabled"><i-c n="AudioWaveform"></i-c>语气提示</button>
     <button @click="tryVisor"><i-c n="Play"></i-c>试播一句</button>
     <button @click="sceneToggle" :disabled="pending||clipCapture" :aria-pressed="scene"><i-c n="Eye"></i-c>{{scene?'关闭示例':active?'停用相机看示例':'示例画面'}}</button>
     <button v-if="point" @click="resetPoint"><i-c n="RotateCcw"></i-c>取消跟随</button>
     <p>点选取景中的位置，字幕会跟随该处移动。请先征得对方同意。{{android?'系统语音可能联网。':''}}</p>
     <button @click="switchLens('film')"><i-c n="Film"></i-c>AR 观影</button>
     <button @click="switchLens('meet')"><i-c n="Radio"></i-c>会议与环境</button>
    </div>
    <div v-if="visor&&sheet==='sign'" class="vsRec">
     <button @click="toggleRecognition" :disabled="pending" :aria-pressed="recognizing||loading"><i-c :n="recognizing||loading?'Square':'Hand'"></i-c>{{recognizing||loading?'停止识别':'开启识别'}}</button>
     <span>{{prompt}}</span>
    </div>
    <div class="duetHead">
     <h2>本次对话 <small v-if="state.messages.length">{{state.messages.length}}</small></h2>
     <button v-if="!android" @click="$root.toggleTones()" :aria-pressed="$root.toneEnabled" aria-label="语气提示">语气</button>
     <button @click="copy" :disabled="!state.messages.length" aria-label="复制对话" title="复制对话"><i-c n="NotebookPen"></i-c></button>
     <button @click="clear" :disabled="!state.messages.length&&!state.draft&&!state.otherDraft&&!parts.length" aria-label="清空对话" title="清空对话"><span v-if="clearCheck">确认清空</span><i-c v-else n="Trash2"></i-c></button>
    </div>
    <div class="duetLog" ref="log" role="log" aria-label="对话记录">
     <div v-if="!state.messages.length&&!partial&&!visor" class="duetIdle">
      <i-c n="MessagesSquare"></i-c><strong>{{recording?'正在聆听…':'从一句问候开始'}}</strong>
      <span>点「语音转手语」，对方说完后数字人自动演示。<br>未收录的部分请看原文字幕。</span>
      <div v-if="!recording"><button class="trySigns" @click="review({who:'示例',text:'你好，请问现在几点了？谢谢！'})"><i-c n="Play"></i-c>试播一句</button>
       <button class="trySigns" v-if="!embedded&&!visor" @click="enterVisor(false)"><i-c n="Lens"></i-c>预览 HUD</button>
      </div>
     </div>
     <div v-if="visor&&!state.messages.length&&!partial" class="duetIdle"><span>还没有对话。开启语音或发出回复后，记录会显示在这里。</span></div>
     <div v-for="(msg,i) in state.messages" :key="msg.id" class="duetLine" :class="{mine:msg.who==='我'}">
      <small>{{msg.who}}　{{msg.at}} <b v-if="msg.tone&&$root.toneEnabled"> · {{msg.tone}}</b><b v-if="caption===msg&&playing&&!miss"> · 正在演示</b></small>
      <button class="duetText" @click="review(msg)" :title="'重新显示并播放手语 · '+msg.text">{{msg.text}}</button>
      <div class="msgTools" v-if="i===state.messages.length-1||caption===msg">
       <button @click="editMessage(msg)">修改</button>
       <button @click="review(msg)">看手语</button>
       <button @click="reading?$emit('stop'):$emit('read',msg.text)">{{reading?'停止':'朗读'}}</button>
      </div>
     </div>
     <div class="duetLine liveSpeech" v-if="partial"><small>正在说</small><div>{{partial}}</div></div>
    </div>
    <div v-if="fullSign" class="streamBox clipPanel">
     <div class="teachRow"><strong>整句识别 <small>本机实验版 · 2,000 词</small></strong><button @click="closeClip();if(visor)showSheet('')">关闭</button></div>
     <div class="modelSwitch" role="group" aria-label="选择整句识别模型">
      <button v-for="m in ['m2etp','corrnet']" :aria-pressed="clipModel===m" :disabled="clipBusy||clipCapture" @click="switchClipModel(m)">{{m==='m2etp'?'M2ETP · 双路':'CorrNet · 轻量'}}</button>
     </div>
     <p role="status">{{clipInfo||'上身和双手居中，录制或选择 0.5 至 6 秒视频。仅本机处理，结果请核对。'}}</p>
     <div v-if="!clipCapture&&!clipBusy" class="framePref">
      <button @click="autoFrame=!autoFrame" :aria-pressed="autoFrame">{{autoFrame?'取景检查已开' :'取景检查已关'}}</button>
      <small>{{autoFrame?'检查上身与手部':'请站在画面中央'}}</small>
     </div>
     <div class="teachRow" v-if="!clipBusy">
      <button class="arGo" @click="clipCapture?finishClip():startClip()">{{clipCapture?'结束并识别':active?'录制一句':'打开相机'}}</button>
      <button v-if="!clipCapture" @click="$refs.clipFile.click()">选择短视频</button>
      <input type="file" hidden accept="video/*" ref="clipFile" @change="readClip">
     </div>
     <div v-if="clipCapture||clipBusy" class="clipMeter"><i :style="{width:clipProgress+'%'}"></i></div>
     <div v-for="(words,i) in clipChoices" class="clipOption"><span>{{i+1}}</span><button @click="acceptClip(words)">{{words.join(' · ')}}　＋</button></div>
    </div>
    <div class="streamBox" v-if="!fullSign&&(recognizing||loading||parts.length||teaching)">
     <div class="streamTabs" v-if="recognizing&&!teaching">
      <button v-for="(label,i) in ['日常','数字','个人']" :aria-pressed="group===i" class="numberKey" @click="setGroup(i)">{{label}}</button>
      <button @click="toggleTeach" class="teachKey">教我手语</button>
     </div>
     <div class="teachBox" v-if="teaching">
      <div class="teachRow"><strong>我的手语 · {{bank.length}} / 40</strong><button @click="toggleTeach">完成</button></div>
      <input v-model="meaning" maxlength="40" placeholder="输入一个词或一句话" aria-label="个人手语含义" :disabled="training||samples.length>0">
      <p role="status">{{trainNote||'双手离开画面，点采集后做一次动作，再放下手。连续采集两次，特征只存在本机。'}}</p>
      <div class="teachRow"><button class="arGo" @click="train" :disabled="!meaning.trim()||training||!recognizing">采集第 {{samples.length+1}} 次</button><button v-if="training||samples.length" @click="cancelTrain">重新采集</button></div>
      <div class="teachRow" v-for="e in bank"><span>{{e.text}}</span><button @click="forgetSign(e)">删除</button></div>
     </div>
     <template v-else>
      <div class="signCandidate" v-if="recognizing||loading">
       <span>{{loading?'加载中':group===2?(handCount?'放下手结束动作':'等待个人手势'):current||'等待手势'}}<i :style="{width:hold*100+'%'}"></i></span>
       <button @click="bones=!bones" aria-label="显示骨架" :aria-pressed="bones"><i-c n="Activity"></i-c></button>
       <button @click="streamPause" :aria-pressed="paused">{{paused?'继续':'暂停'}}</button>
      </div>
      <div class="wordTray" ref="tray" role="status">
       <span v-if="!parts.length">{{group===2&&!bank.length?'点「教我手语」添加常用短句':'连续收词 · 放下手停顿断句'}}</span>
       <button v-for="(w,i) in parts" :class="{unknown:w==='待确认'}" @click="fixWord(i)" :aria-pressed="fixing===i">{{w}}</button>
      </div>
      <form v-if="fixing>=0" class="teachRow" @submit.prevent="replacePart"><input v-model="correction" maxlength="40" aria-label="修正词语"><button>替换</button><button type="button" @click="replacePart(true)">移除</button></form>
      <div class="teachRow" v-else-if="parts.length">
       <button @click="undoPart">撤回</button><button v-if="!android&&parts.length>1&&!parts.includes('待确认')" :disabled="rewording" @click="polish">{{rewording?'整理中':'整理成句'}}</button><span>{{parts.includes('待确认')?'请点黄色词核对':'点词可改'}}</span>
       <button @click="append" :disabled="parts.includes('待确认')" class="addSign">加入回复</button>
      </div>
      <div v-if="proposal" class="clipOption"><span>建议</span><button @click="append(proposal)">{{proposal}}　＋</button></div>
     </template>
    </div>
    <div class="duetCompose">
     <div class="duetShortcuts">
      <button @click="panel('quick')" :aria-expanded="drawer==='quick'"><i-c n="MessageCircle"></i-c>常用语</button>
      <button @click="panel('words')" :aria-expanded="drawer==='words'"><i-c n="Hand"></i-c>手语词表</button>
      <button :aria-expanded="fullSign" @click="visor?hudClip():openClip()">整句识别</button>
      <button v-if="!android" @click="panel('ai')" :aria-expanded="drawer==='ai'"><i-c n="Sparkles"></i-c>回复建议</button>
     </div>
     <div v-if="drawer" class="duetDrawer">
      <template v-if="drawer==='words'">
       <div><button @click="changeGroup" class="numberKey">{{numbers?'切到日常':'切到数字'}}</button><span>点词看示范</span></div>
       <button v-for="s in choices" @click="example(s)" :aria-pressed="word===s&&!miss">{{s}}</button>
      </template>
      <template v-else>
       <span v-if="drawer==='ai'&&!$root.choices.length">{{$root.askBusy?'正在拟写…':aiMessage}}</span>
       <button v-for="s in drawer==='ai'?$root.choices:phrases" @click="fill(s)">{{s}}</button>
      </template>
     </div>
     <div class="duetInput">
      <textarea ref="editor" rows="2" maxlength="350" v-model="draft" :aria-label="other?'输入对方的话':'输入我的回复'" :placeholder="other?'输入对方的话…':'输入回复，或加入已识别的手语…'" @keydown.enter.exact="submitKey"></textarea>
      <div class="duetSend">
       <button class="whoKey" @click="switchWriter" aria-label="切换输入人">{{other?'对方':'我'}}<i-c n="RotateCw"></i-c></button>
       <button v-if="editing" @click="cancelEdit">取消</button>
       <button v-else @click="previewDraft" :disabled="!draft.trim()" title="预览手语">看手语</button>
       <button v-if="!other&&!editing" @click="submit(false)" :disabled="!draft.trim()">展示</button>
       <button class="arGo" @click="submit(true)" :disabled="!draft.trim()"><i-c :n="other||editing?'Check':'Volume2'"></i-c>{{editing?'保存':other?'确认发言':'朗读'}}</button>
      </div>
     </div>
    </div>
   </div>
  </div>
 </div>`,
 methods:{
  enterVisor(camera){
   if(this.visor)return;
   this._previous=document.activeElement;this._mirror=this.mirror;this._hiddenActor=this.hiddenActor;
   this.visor=true;this.wide=false;this.hiddenActor=false;this.scene=!camera&&!this.active;
   this.sheet=this.clipCapture||this.clipBusy?'clip':this.teaching?'sign':'';
   document.documentElement.classList.add('vsOpen');
   const update=()=>{this.clockText=new Date().toTimeString().slice(0,5)};
   update();this._clock=setInterval(update,10000);
   this.$nextTick(()=>{this.$refs.visorExit?.focus({preventScroll:true});this.draw()});
   if(camera&&!this.active&&!this.pending){
    this.mirror=false;this.camera()
   }
   if(this.scene&&!this.caption)this.tryVisor()
  },
  exitVisor(){
   if(!this.visor)return;
   clearInterval(this._clock);document.documentElement.classList.remove('vsOpen');
   if(!this._dead)this.$emit('stop');
   this.closeClip();this.stopCamera();this.visor=this.scene=false;this.sheet='';
   this.mirror=this._mirror;this.hiddenActor=this._hiddenActor;
   this.partial='';this.waiting=[];this.fromMic=false;
   if(this.caption?.who==='示例')this.example('你好');
   if(!this._dead)this.$nextTick(()=>{this._previous?.focus?.({preventScroll:true});this.draw()})
  },
  tryVisor(){
   this.hiddenActor=false;
   this.review({who:'示例',text:'你好，请问现在几点了？谢谢！'})
  },
  showSheet(key){
   this.sheet=this.sheet===key?'':key;
   if(this.sheet==='log')this.scroll();
   if(this.sheet==='actor')this.followStep();
   this.$nextTick(()=>{
    const target=this.sheet==='actor'?this.$el.querySelector('.duetTransport button'):this.$refs.sheetClose;
    if(this.sheet)target?.focus({preventScroll:true});
    else if(!document.activeElement?.getClientRects().length)this.$refs.visorExit?.focus({preventScroll:true})
   })
  },
  hudCamera(){
   if(this.active){this.stopCamera();return}
   this.mirror=false;this.camera()
  },
  sceneToggle(){
   if(this.active)this.stopCamera();
   this.scene=!this.scene;this.sheet='';
   if(this.scene)this.tryVisor()
  },
  switchLens(mode){this.exitVisor();this.$emit('lens',mode)},
  hudSign(){
   this.showSheet('sign');
   if(this.sheet&&!this.recognizing&&!this.loading&&!this.parts.length)this.toggleRecognition()
  },
  hudClip(){
   if(!this.fullSign)this.openClip();
   this.showSheet('clip')
  },
  listen(){if(this.visor&&!this.recording)this.sheet='';this.partial='';this.$emit('listen')},
  panel(name){
   if(this.fullSign)this.closeClip();
   this.drawer=this.drawer===name?'':name;
   if(this.drawer==='ai'){
    const last=[...this.state.messages].reverse().find(m=>m.who==='对方');
    this.aiMessage=last?'暂时没有可用的建议，请使用常用语。':'收到对方发言后，就能生成回复建议。';
    if(last){this.$root.clearSuggestions();this.$root.suggest(last.text)}
   }
  },
  changeGroup(){this.setGroup(this.numbers?0:1)},
  receive(text,kind,tone){
   if(kind==='partial'){this.partial=text;this.scroll();return}
   this.partial='';if(kind==='line'&&text.trim())this.add('对方',text,tone,true)
  },
  add(who,text,tone='',spoken=false){
   const messages=this.state.messages;
   messages.push({id:++this.state.next,who,text,tone,at:new Date().toTimeString().slice(0,5)});
   if(messages.length>300){
    const removed=messages.shift();if(this.waiting[0]===removed)this.waiting.shift()
   }
   if(spoken&&this.unfinished)this.waiting.push(messages.at(-1));
   else this.review(messages.at(-1),spoken);
   this.scroll();
   if(who==='对方'&&!this.android){
    this.$root.clearSuggestions();if(this.drawer==='ai')this.$root.suggest(text)
   }
  },
  scroll(){this.$nextTick(()=>{const el=this.$refs.log;if(el)el.scrollTop=el.scrollHeight})},
  review(msg,spoken=false){
   if(!spoken)this.waiting=[];
   if(this.visor&&!spoken)this.sheet='';
   this.fromMic=spoken;this.caption=msg;this.demo=false;this.source=msg.text;this.translate()
  },
  latest(){const msg=this.waiting.at(-1);this.waiting=[];if(msg)this.review(msg,true)},
  followStep(){
   this.$nextTick(()=>{
    const row=this.$refs.steps,btn=row?.children[this.index],cap=this.$refs.subtitle;
    if(btn)row.scrollLeft=btn.offsetLeft-(row.clientWidth-btn.offsetWidth)/2;
    if(cap)cap.scrollTop=Math.max(0,(cap.querySelector('mark')?.offsetTop||0)-cap.clientHeight/3)
   })
  },
  previewDraft(){this.review({who:'预览',text:this.draft.trim()})},
  example(s){if(this.visor){this.sheet='';this.hiddenActor=false}this.waiting=[];this.fromMic=false;this.demo=true;this.caption=null;this.source=s;this.translate()},
  fill(s){this.cancelEdit();this.other=false;this.draft=s;this.drawer='';this.$refs.editor.blur();if(!this.visor)this.previewDraft()},
  switchWriter(){this.cancelEdit();this.other=!this.other;this.$refs.editor.focus()},
  editMessage(msg){
   if(this.visor)this.sheet='reply';
   this.cancelEdit();this.other=msg.who==='对方';this.savedDraft=this.draft;
   this.editing=msg;this.draft=msg.text;this.$refs.editor.focus()
  },
  cancelEdit(){if(this.editing){this.draft=this.savedDraft;this.editing=null}},
  submitKey(e){if(!e.isComposing){e.preventDefault();this.submit(true)}},
  submit(read){
   const text=this.draft.trim();if(!text)return;
   this.drawer='';this.partial='';this.$refs.editor.blur();
   if(this.editing){
    const msg=this.editing;msg.text=text;msg.tone='';this.cancelEdit();this.review(msg);
    if(msg.who==='对方')this.$root.clearSuggestions?.();
    this.other=false;return
   }
   const mine=!this.other;
   this.add(mine?'我':'对方',text);
   this.draft='';this.other=false;
   if(mine&&read)this.$emit('read',text)
  },
  async copy(){
   const s=this.state.messages.map(m=>m.at+'  '+m.who+'　'+m.text).join('\n');
   try{if(this.android)phoneLens.copy(s);else await navigator.clipboard.writeText(s);this.$emit('notify','记录已复制')}
   catch{this.$emit('notify','复制失败，可手动选取文字')}
  },
  clear(){
   if(!this.clearCheck){this.clearCheck=true;this._clear=setTimeout(()=>this.clearCheck=false,3000);return}
   this.closeClip();this.$emit('stop');this.$root.clearSuggestions?.();clearTimeout(this._clear);this.clearCheck=this.other=false;this.editing=null;
   Object.assign(this.state,newDialogue());this.savedDraft=this.partial=this.drawer='';this.teaching=this.paused=false;this.fixing=-1;this.group=0;this.cancelTrain();
   this.example('你好')
  },
  translate(){
   this.playing=false;if(!this.visor)this.hiddenActor=false;
   this.sequence=voiceSignPlan(this.source);
   this.miss=!this.sequence.some(s=>s.word);
   this.index=this.progress=0;
   if(this.miss)this.sequence=[{word:'',text:this.source}];
   if(this.error3d){this.waiting=[];return}
   this.restart();this.draw()
  },
  speed(){const rates=[.5,.75,1,1.25];this.rate=rates[(rates.indexOf(this.rate)+1)%rates.length]},
  jump(i){this.index=i;this.progress=0;this.playing=true;this._last=performance.now()},
  restart(){this.jump(0)},
  playPause(){
   if(this.index===this.sequence.length-1&&this.progress>=1){
    if(this.waiting.length)this.review(this.waiting.shift(),true);else this.restart();return
   }
   this.playing=!this.playing;this._last=performance.now()
  },
  scrub(e){
   const x=Number(e.target.value);this.playing=false;
   this.index=Math.min(this.sequence.length-1,Math.floor(x));this.progress=x-this.index;this.draw()
  },
  draw(){
   if(this.miss||this.error3d||this._dead)return;
   try{if(!this._actor)this._actor=signAvatar(this.$refs.model);
    this._actor.draw(this.word,this.index===this.sequence.length-1?Math.min(.856,this.progress):this.progress)
   }catch{this.error3d=true;this.playing=false;this.waiting=[]}
  },
  tick(now){
   if(this._dead)return;
   this._raf=requestAnimationFrame(this.tick);
   if(document.hidden)return;
   if(this.playing&&now-this._last>=32){
    const duration=!this.word?Math.min(5600,900+this.step.text.length*185):
      ['你好','谢谢','再见','不知道','几点','上班','多少钱','求助'].includes(this.word)?2250:1650;
    this.progress+=Math.min(130,now-this._last)*this.rate/duration;this._last=now;
    if(this.progress>=1){
     if(this.index===this.sequence.length-1){
      this.progress=1;this.playing=false;
      if(this.waiting.length)this.review(this.waiting.shift(),true)
     }
     else{this.progress=0;this.index++}
    }
    this.draw()
   }
   if(!this.recognizing||!this.active||!this._detector||now-this._stamp<70)return;
   const video=this.$refs.video;
   if(video.readyState<2||this._videoTime===video.currentTime)return;
   this._stamp=now;this._videoTime=video.currentTime;
   try{
    const frame=this._detector.read(video,now,this.numbers&&!this.teaching);
    this.handCount=frame.hands.length;this.body=!!frame.pose;
    if(this.bones)signDraw(this.$refs.bones,this.$refs.frame,frame,this.mirror);
    if(this.paused||this.fixing>=0)return;
    if(this.teaching||this.group===2){this.personalFrame(frame,now);return}
    const {word,progress}=this._sequence.update(frame.hands,frame.pose,now,this.numbers,frame.face);
    this.current=word;this.hold=progress;
    this._sameRun=!this._flow.gap;
    const {out,breakHere}=this._flow.step({word,progress},this.handCount>0,now);
    out.forEach(this.addPart);
    if(breakHere&&this.group===0)this.addPart('。')
   }catch{this.stopRecognition();this.$emit('notify','手语识别中断，请重试')}
  },
  openClip(){
   if(this.fullSign){this.closeClip();return}
   this.stopRecognition();this.fullSign=true;this.drawer='';this.clipInfo='';this.fixing=-1
  },
  closeClip(){
   this._cslId++;clearInterval(this._clipTimer);this._cslRequest?.abort();this._rgb=[];
   this.clipInfo='';this.clipCapture=this.fullSign=this.clipBusy=false;this.clipChoices=[];
   if(this._fileVideo){this._fileVideo.pause();this._fileVideo.removeAttribute('src');this._fileVideo.load();this._fileVideo=null}
  },
  switchClipModel(model){
   if(this.clipBusy||this.clipCapture||model===this.clipModel)return;
   this.clipModel=model;this.clipChoices=[];this.clipInfo='';this.clipProgress=0
  },
  takeFrame(video,ctx){
   const {videoWidth:w,videoHeight:h}=video,c=ctx.canvas;
   if(!w||!h)throw Error('请检查视频画面');
   if(!this._rgb.length){c.width=224;c.height=224}
   const side=Math.min(w,h);
   ctx.drawImage(video,(w-side)/2,(h-side)/2,side,side,0,0,224,224);
   this._rgb.push(ctx.getImageData(0,0,c.width,c.height));this.clipProgress=this._rgb.length/1.5
  },
  frameContext(){
   this._rgb=[];this.clipChoices=[];this.clipProgress=0;this._lastClip=-1;
   return document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  },
  sentenceResult(id,data){
   const job=this._native;
   if(!job||job.id!==id)return;
   if(data.progress){this.clipProgress=data.progress;this.clipInfo='手机离线分析中 · '+data.progress+'%';return}
   if(data.error){job.reject(Error(data.error));return}
   try{job.resolve(cslDecode(data))}catch{job.reject(Error('词序解析失败，请重新录制'))}
  },
  async nativeClip(frames,signal){
   const id=++nativeSentenceId;
   if(!phoneLens.cslBegin(id,frames.length,this.clipModel==='m2etp'))throw Error('手机无法开始推理，请重新进入交流。');
   let fail,timer;
   const pending=new Promise((resolve,reject)=>{this._native={id,resolve,reject};fail=reject});
   const cancel=()=>{phoneLens.cslCancel();fail(Error('已取消'))};
   signal.addEventListener('abort',cancel,{once:true});
   timer=setTimeout(()=>{phoneLens.cslCancel();fail(Error('手机处理超时，请缩短句子。'))},this.clipModel==='m2etp'?300000:150000);
   (async()=>{
    for(let i=0;i<frames.length;i++){
     if(signal.aborted||this._native?.id!==id)return;
     let str='';const frame=frames[i];
     for(let offset=0;offset<frame.length;offset+=8192)str+=String.fromCharCode(...frame.subarray(offset,offset+8192));
     if(!phoneLens.cslFrame(id,i,btoa(str)))throw Error('画面传输中断，请重试。');
     frames[i]=null;
     if(i%6===0)await new Promise(r=>setTimeout(r,0))
    }
   })().catch(fail);
   try{return await pending}
   finally{
    clearTimeout(timer);signal.removeEventListener('abort',cancel);
    if(this._native?.id===id){this._native=null;phoneLens.cslCancel()}
   }
  },
  async startClip(){
   if(this.pending||this.clipBusy)return;
   const id=++this._cslId;
   if(!this.active){
    await this.camera();
    if(this.active)this.clipInfo='调整距离，让头部、双肩和手部入镜，再点「录制一句」。';
    return
   }
   if(id!==this._cslId||!this.active)return;
   const ctx=this.frameContext(),start=performance.now();this.clipCapture=true;
   this._clipTimer=setInterval(()=>{
    const elapsed=performance.now()-start;
    if(!this.active||id!==this._cslId){this.closeClip();return}
    if(elapsed<1000){this.clipInfo='准备开始，请双手入镜…';return}
    this.clipInfo='录制中 · '+Math.min(6,(elapsed-1000)/1000).toFixed(1)+' / 6 秒';
    try{
     const v=this.$refs.video;
     if(v.currentTime!==this._lastClip){
      this._lastClip=v.currentTime;
      const target=Math.min(150,Math.floor((elapsed-1000)/40)+1);
      if(target>this._rgb.length){
       this.takeFrame(v,ctx);
       while(this._rgb.length<target)this._rgb.push(this._rgb.at(-1))
      }
     }
     if(this._rgb.length>=150||elapsed>=7000)this.finishClip()
    }catch{this.closeClip();this.$emit('notify','画面读取失败，请重试')}
   },40)
  },
  async readClip(e){
   const file=e.target.files[0];e.target.value='';if(!file)return;
   const id=++this._cslId,v=this._fileVideo=document.createElement('video'),url=URL.createObjectURL(file),ctx=this.frameContext();
   this.clipBusy=true;this.clipInfo='正在读取短视频…';v.muted=true;v.playsInline=true;
   const until=event=>new Promise((resolve,reject)=>{
    const fail=()=>{clearTimeout(timer);reject(Error('无法读取，请换用标准 MP4 短视频。'))};
    const timer=setTimeout(fail,4500);v.onerror=fail;
    v['on'+event]=()=>{clearTimeout(timer);resolve()}
   });
   try{
    const ready=until('loadeddata');v.src=url;await ready;
    if(!(v.duration>=.48&&v.duration<=6.05))throw Error('请选择 0.5 至 6 秒的视频。');
    const n=Math.min(150,Math.round(v.duration*25));
    for(let i=0;i<n;i++){
     if(id!==this._cslId)return;
     if(i){const done=until('seeked');v.currentTime=i/25;await done}
     if(id!==this._cslId)return;
     this.takeFrame(v,ctx);this.clipInfo='读取画面 · '+(i+1)+' / '+n
    }
    await this.finishClip()
   }catch(e){if(id===this._cslId){this.clipInfo=e.message;this.clipBusy=false;this._rgb=[]}}
   finally{URL.revokeObjectURL(url);if(this._fileVideo===v)this._fileVideo=null}
  },
  async finishClip(){
   clearInterval(this._clipTimer);this.clipCapture=false;
   if(this._rgb.length<12){this._rgb=[];this.clipInfo='录制时间太短，请重试。';this.clipBusy=false;return}
   const id=this._cslId,stills=this._rgb;this._rgb=[];this._cslRequest=new AbortController();const signal=this._cslRequest.signal;
   this.clipBusy=true;this.clipInfo=this.autoFrame?'正在检查手部和上半身…':'正在准备视频…';this.clipProgress=4;
   try{
    const frames=await prepareCsl(stills,signal,this.autoFrame);if(id!==this._cslId||signal.aborted)return;
    this.clipInfo='本机正在分析动作与词序…';this.clipProgress=this.android?10:65;
    const r=this.android?await this.nativeClip(frames,signal):await (await api('sign',new Blob(frames),{'X-Sign-Model':this.clipModel},signal)).json();
    if(id===this._cslId){this.clipProgress=100;this.clipChoices=r.choices;this.clipInfo=r.note+(r.choices.length?' 点一行进入核对。':'')}
   }catch(e){if(id===this._cslId)this.clipInfo=e.message}
   finally{if(id===this._cslId)this.clipBusy=false}
  },
  acceptClip(words){
   if(this.parts.length+words.length>60)return this.$emit('notify','请先处理已有词语');
   this.parts.push(...words);this.closeClip();if(this.visor)this.sheet="sign"
  },
  async polish(){
   const key=JSON.stringify(this.parts);this.rewording=true;
   try{
    const r=await jsonApi('sentence',{words:this.parts.slice()});
    if(key!==JSON.stringify(this.parts)||this._dead)return;
    this.proposal=r.text;if(!r.text)this.$emit('notify',r.note)
   }catch{this.$emit('notify','请检查本机模型服务。')}
   finally{this.rewording=false}
  },
  setGroup(i){
   this.group=i;this.state.numbers=i===1;this.reset();this.paused=false;
   if(i===2&&!this.bank.length)this.toggleTeach()
  },
  streamPause(){this.paused=!this.paused;this.reset()},
  fixWord(i){this.fixing=this.fixing===i?-1:i;this.correction=this.parts[i]==='待确认'?'':this.parts[i];this._flow.pending=null},
  replacePart(remove){
   if(remove===true)this.parts.splice(this.fixing,1);
   else if(this.correction.trim())this.parts[this.fixing]=this.correction.trim();
   else return;
   this.fixing=-1;this._flow.pending=null
  },
  undoPart(){if(this.parts.at(-1)==='。')this.parts.pop();this.parts.pop();this._wordTime=-Infinity},
  addPart(w){
   const last=this.parts.at(-1);
   if(!w||w==='。'&&(!last||last==='。'||last==='待确认')||w==='待确认'&&last===w)return;
   if(this.parts.length>=60){this.paused=true;this.$emit('notify','请先核对并加入回复');return}
   if(this.group===0&&((last==='你'&&w==='你好')||(last==='好'&&w==='谢谢'))&&performance.now()-this._wordTime<1200&&this._sameRun)this.parts.pop();
   this.parts.push(w);this._wordTime=performance.now();
   this.$nextTick(()=>{const el=this.$refs.tray;if(el)el.scrollTop=el.scrollHeight})
  },
  append(sentence){
   if(!this.parts.length||this.parts.includes('待确认'))return;
   this.cancelEdit();this.other=false;
   const next=phraseText([this.draft,...(typeof sentence==='string'?[sentence]:this.parts)]);
   if(next.length>350)return this.$emit('notify','回复已满，请先发送');
   this.draft=next;this.parts.splice(0);this.drawer='';this.fixing=-1;
   if(this.visor)this.sheet="reply";else if(!this.recording)this.previewDraft()
  },
  toggleTeach(){this.teaching=!this.teaching;this.cancelTrain();this.paused=false;this.fixing=-1;this.reset()},
  train(){
   if(this.bank.length>=40||this.bank.some(e=>e.text===this.meaning.trim())||this.meaning.trim()==='待确认'){
    this.trainNote='请更换名称或先删除原来的词条。';return
   }
   this.reset();this.training=true;this._since=performance.now();this.trainNote='请将手举到画面内，做完动作放下手。'
  },
  cancelTrain(){this.training=false;this.samples=[];this.meaning=this.trainNote='';this.reset()},
  saveBank(next){
   try{localStorage.setItem('swj-gesture-1',JSON.stringify(next));this.bank=next;return true}
   catch{this.trainNote='本机存储不可用，请检查空间或隐私设置。';return false}
  },
  forgetSign(e){
   if(this.training)return;
   if(this.removing!==e.text){this.removing=e.text;this.trainNote='再点一次删除「'+e.text+'」';return}
   if(this.saveBank(this.bank.filter(x=>x!==e))){this.trainNote='已删除';this.removing='';this.reset()}
  },
  personalFrame(frame,now){
   if(this.teaching&&!this.training)return;
   const v=gestureVector(frame);
   if(v&&!this._waitHand){
    this._clip.push(v);this._handAt=now;
    if(this.training)this.trainNote='正在采集，完成后请放下手。';
    if(this._clip.length>=48){this._waitHand=true;if(this.training)this.trainNote='动作过长，请放下手重试。'}
   }
   if(!v&&this._waitHand&&now-this._handAt>320){this._clip=[];this._waitHand=false;this.training=false;return}
   if(!this.training&&!v&&!this._clip.length&&now-this._handAt>=1350){this.addPart('。');this._handAt=undefined}
   if(this.training&&!this._clip.length&&now-this._since>8000){this.training=false;this.trainNote='未检测到手，请重试。'}
   if(v||!this._clip.length||now-this._handAt<300)return;
   const clip=this._clip;this._clip=[];
   if(!this.training){
    if(clip.length>=4)this.addPart(gestureMatch(this.bank,clip)||'待确认');return
   }
   this.training=false;
   if(clip.length<4){this.trainNote='动作太短，请保持片刻。';return}
   if(!this.samples.length){this.samples=[clip];this.trainNote='第一次已采集，请以相同角度再做一次。';return}
   const d=gestureDTW(this.samples[0],clip);
   if(d>.29){this.trainNote='两次动作差异较大，请重试第二次。';return}
   if(gestureMatch(this.bank,clip)){this.trainNote='和已存动作相似，请换一个更容易区分的动作。';return}
   const e={text:this.meaning.trim(),samples:[this.samples[0],clip],limit:Math.min(.34,Math.max(.16,d*1.5+.045))};
   if(this.saveBank([...this.bank,e])){
    this.toggleTeach();this.setGroup(2);this.$emit('notify','已保存「'+e.text+'」，请再做一次试试')
   }
  },
  reset(){
   this._sequence?.clear();this._flow?.reset();this.current='';this.hold=this.handCount=0;this.body=false;this._clip=[];this._handAt=undefined;this._waitHand=false;this._wordTime=-Infinity
  },
  resetPoint(){clearInterval(this._follow);this.track='';this.point=null},
  anchor(e){
   if(this.visor&&this.sheet){this.showSheet("");return}
   if(!this.active)return;
   this.resetPoint();
   const view=this.$refs.frame,rect=view.getBoundingClientRect();
   const x=(e.clientX-rect.left)/rect.width*100,y=(e.clientY-rect.top)/rect.height*100;
   this.point={x,y};
   this._follow=lensTracker(this.$refs.video,view,{x:this.mirror?100-x:x,y},p=>{
    if(!p){this.resetPoint();this.track='跟踪丢失，请点选轮廓清晰的位置';return}
    this.track='字幕正在跟随选点';this.point={x:this.mirror?100-p.x:p.x,y:p.y}
   })
  },
  stopRecognition(){
   this._modelId++;this._abort?.abort();this._detector?.close();this._detector=null;
   this.recognizing=this.loading=this.paused=this.teaching=false;this.fixing=-1;this.cancelTrain()
  },
  stopCamera(){
   this._request++;this.stopRecognition();this.resetPoint();
   const v=this.$refs.video;
   if(v){v.srcObject?.getTracks().forEach(t=>t.stop());v.srcObject=null}
   this.active=this.pending=false
  },
  async flipCamera(){
   const recognize=this.recognizing||this.loading;
   this.stopCamera();this.mirror=!this.mirror;
   await this.camera();if(this.active&&recognize)this.toggleRecognition()
  },
  toggleCamera(){if(this.active)this.stopCamera();else this.camera()},
  async toggleRecognition(){
   this.closeClip();
   if(this.recognizing||this.loading){this.stopRecognition();return}
   if(!this.active)await this.camera();
   if(!this.active||this._dead)return;
   this.loading=true;this._stamp=-Infinity;this._videoTime=-1;
   const id=++this._modelId;
   try{
    this._abort=new AbortController();
    const engine=await signLoad(this._abort.signal);
    if(id!==this._modelId){engine?.close();return}
    this._detector=engine;this.recognizing=true;
   }catch{if(id===this._modelId)this.$emit('notify','手语模型加载失败，请检查本地资源。仍可使用取景和语音。')}
   finally{if(id===this._modelId)this.loading=false}
  },
  async camera(){
   if(this.pending||this.active)return;
   this.pending=true;
   const id=++this._request;
   try{
    const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:this.mirror?'user':'environment'},width:{ideal:960},height:{ideal:720}},audio:false});
    if(id!==this._request){s.getTracks().forEach(t=>t.stop());return}
    const v=this.$refs.video;v.srcObject=s;
    this.mirror=(s.getVideoTracks()[0].getSettings()?.facingMode|| (this.mirror?'user':'environment'))==='user';
    s.getTracks()[0].onended=()=>{if(id===this._request)this.stopCamera()};
    await v.play();if(id===this._request){this.active=true;this.scene=false}
   }catch{if(id===this._request){this.stopCamera();this.$emit('notify','无法访问相机，请检查权限。仍可打字和转写。')}}
   finally{if(id===this._request)this.pending=false}
  },
  collapse(){
   if(this.visor){if(this.sheet)this.showSheet('');else this.exitVisor();return true}
   if(this.wide){this.wide=false;return true}
   if(this.fullSign){this.closeClip();return true}
   if(this.teaching){this.toggleTeach();return true}
   if(this.fixing>=0){this.fixing=-1;return true}
   if(this.drawer){this.drawer='';return true}
   if(this.editing){this.cancelEdit();return true}
   return false
  },
  hide(){if(this.visor)this.exitVisor();const keep=this.fullSign&&!this.clipBusy&&!this.clipCapture;this.closeClip();this.fullSign=keep;this.stopCamera();this.waiting=[];this.fromMic=false;this.playing=this.wide=false;this.partial=''}
 },
 mounted(){
  this._request=this._modelId=this._cslId=0;this._sequence=new SignSequence();this._flow=new SignStream();this.reset();
  this._size=new ResizeObserver(this.draw);this._size.observe(this.$refs.model);
  this._raf=requestAnimationFrame(this.tick);
  if(this.state.messages.length){this.review(this.state.messages.at(-1));this.scroll()}
  else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)this.restart();
  this._key=e=>{
   if(e.key==='Escape'&&this.collapse())e.preventDefault();
   if(this.visor&&e.key==='Tab'){
    const nodes=[...this.$el.querySelectorAll('button:not(:disabled),textarea,input:not(:disabled)')].filter(n=>n.getClientRects().length);
    if(nodes.length&&(e.shiftKey?document.activeElement===nodes[0]:document.activeElement===nodes.at(-1))){
     e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus()
    }
   }
  };
  window.addEventListener('keydown',this._key)
 },
 beforeUnmount(){
  this._dead=true;this.hide();this.cancelEdit();clearTimeout(this._clear);window.removeEventListener('keydown',this._key);
  this._size.disconnect();cancelAnimationFrame(this._raf);this._actor?.dispose()
 }
};
