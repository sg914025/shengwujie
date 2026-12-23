// 声无界 · 安卓采集端 · 张轩博
package cn.shengwujie.mobile;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.os.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MainActivity extends Panel {
    final Handler ui=new Handler(Looper.getMainLooper());
    final ExecutorService network=Executors.newSingleThreadExecutor(),audio=Executors.newSingleThreadExecutor(),transfer=Executors.newSingleThreadExecutor();
    Motion motion;
    final ExecutorService words=Executors.newSingleThreadExecutor();
    boolean captions;
    volatile String token="";
    String lastHistory="";
    final ByteArrayOutputStream phrase=new ByteArrayOutputStream();
    int quiet=0;
    TextView transcription,history,voiceStatus;
    void discardPhrase(){token="";phrase.reset();quiet=0;}
    void setCaptions(boolean on){
        discardPhrase();captions=on;history.setText("");lastHistory="";
        transcription.setText(on?"关闭对话转写":"开启对话转写");
        voiceStatus.setText(on?"请在感知页开启麦克风，手机放稳后确认房间。":"默认关闭。仅在开启后，才会把说话片段发到配对电脑识别。");
        if(!on)detail.setText("对话转写已关闭");
        sync();
    }
    void toggleWords(){
        if(captions){setCaptions(false);return;}
        if(!connected||link==null){note("请先与电脑配对。");return;}
        new AlertDialog.Builder(this).setTitle("开启对话转写？")
            .setMessage("请先征得在场人员同意。短语音将发给配对电脑，在全屋消息中显示原话和语气。本机只回看自己采集的对话。关闭家庭连接会清空记录。")
            .setNegativeButton("取消",null).setPositiveButton("同意并开启",(d,w)->{if(connected&&link!=null)setCaptions(true);}).show();
    }
    void readOwn(JSONObject result){
        if(!captions)return;
        JSONArray list=result.optJSONArray("lines");
        if(list==null){voiceStatus.setText("请把电脑主控更新到支持对话转写的版本。");return;}
        StringBuilder b=new StringBuilder();
        java.text.SimpleDateFormat clock=new java.text.SimpleDateFormat("HH:mm:ss",Locale.CHINA);
        for(int i=0;i<list.length();i++){
            JSONObject x=list.optJSONObject(i);if(x==null)continue;
            int zone=x.optInt("room",-1);
            String tone=x.optString("tone","");
            b.append(clock.format(new Date((long)(x.optDouble("at")*1000)))).append("   ")
             .append(zone>=0&&zone<rooms.length?rooms[zone]:"").append("   ").append(tone.isEmpty()?"语气未知":tone)
             .append("\n").append(x.optString("text")).append("\n\n");
        }
        String text=b.toString().trim();
        if(!lastHistory.equals(text)){lastHistory=text;history.setText(text);}
    }
    void collect(Listener.Sound s,short[] frame){
        if(!captions||token.isEmpty()||!active||!connected||moving||link==null||SystemClock.elapsedRealtime()<acceptAfter){phrase.reset();quiet=0;return;}
        boolean talk=s.label.matches(".*(说话|交谈|旁白|耳语|喊|语音|讲话).*");
        if(!talk&&phrase.size()==0)return;
        int from=phrase.size()==0?0:frame.length/2;
        for(int i=from;i<frame.length;i++){phrase.write(frame[i]&255);phrase.write(frame[i]>>8);}
        quiet=talk?0:quiet+1;
        if(quiet<2&&phrase.size()<218400)return;
        byte[] pcm=phrase.toByteArray();phrase.reset();quiet=0;
        String t=token;Link dest=link;
        voiceStatus.setText("正在电脑上转写…");
        words.execute(()->{
            if(!t.equals(token))return;
            try{
                JSONObject r=dest.send("/caption",new ByteArrayInputStream(pcm),pcm.length,null,t);
                ui.post(()->{if(t.equals(token)){
                    voiceStatus.setText(r.optInt("count")>0?"已同步到全屋消息 · 语气供参考":"这句话没听清，请靠近手机再试。");sync();
                }});
            }catch(Exception e){ui.post(()->{if(t.equals(token))voiceStatus.setText("转写未完成，请检查电脑连接和语音模型。");});}
        });
    }
    Alerts alerts;
    AccountSync account;
    LinearLayout talkPage,housePage,mePage,devicePage;
    ScrollView scroll;
    int selected;
    TextView[] keys=new TextView[4];
    Link link,scan;
    boolean micRequested,visible,active,moving,busy,connected,pairing,video,uploading,granting;
    int room=0,db=-96,generation=0,cameraMode=0;
    String nick;
    String[] rooms={};
    Listener.Sound pending;
    Future<?> task;
    LinearLayout soundPage,videoPage;
    TextView badge,soundTitle,level,detail,mic,sensors,roomLabel,roomAction,connection,connect,paste,t1,t2,videoHint,videoSend,fileInfo,videoLink;
    Meter meter;
    File movie;
    long acceptAfter;
    protected void onCreate(Bundle b){
        super.onCreate(b);
        nick=getPreferences(0).getString("nick",Build.MODEL);
        motion=new Motion(this,()->{if(link!=null&&!moving)invalidateRoom();});
        movie=new File(getCacheDir(),"room.mp4");
        if(!movie.exists()||movie.length()<1024)movie=null;
        account=new AccountSync(this);alerts=new Alerts(this);createScreen();
        ui.post(new Runnable(){public void run(){
            if(visible){refresh();sync();account.tick();}
            ui.postDelayed(this,1100);
        }});
    }
    LinearLayout scanPanel(int gap){
        LinearLayout box=card(videoPage,gap);
        android.graphics.drawable.GradientDrawable bg=shape(0xff091f33,18);
        bg.setStroke(dp(1),0xff174764);box.setBackground(bg);
        return box;
    }
    void createScreen(){
        LinearLayout root=group(false);root.setBackgroundColor(BG);
        scroll=new ScrollView(this);
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout nav=put(root,group(true),-2,0,0);nav.setPadding(dp(8),dp(6),dp(8),dp(8));nav.setBackgroundColor(CARD);
        String[] sections={"感知","交流","家庭","我的"};
        for(int i=0;i<4;i++){
            final int k=i;
            TextView item=btn(sections[i],false,v->page(k));
            item.setTextSize(13);item.setPadding(0,dp(6),0,dp(4));item.setCompoundDrawablePadding(dp(3));
            keys[i]=put(nav,item,58,0,1);
        }scroll.setFillViewport(true);
        LinearLayout main=group(false);main.setGravity(Gravity.TOP);
        main.setPadding(dp(20),dp(18),dp(20),dp(26));scroll.addView(main);setContentView(root);
        LinearLayout bar=put(main,group(true),-2,0,0);
        ImageView icon=new ImageView(this);icon.setImageResource(R.drawable.wave);bar.addView(icon,dp(39),dp(39));gap(bar,10);
        put(bar,txt("声无界",22,BRIGHT,true),-2,0,1);
        badge=put(bar,txt("",13,MINT,true),-2,0,0);
        talkPage=put(main,group(false),-2,0,0);
        label(talkPage,"交流与字幕",23,BRIGHT,22);
        lensCard("面对面交流","语音转手语、动作识别与 AR 眼镜","talk");
        lensCard("会议与环境","会议转写、环境声音与字幕跟随","meet");
        lensCard("影音字幕","观看影视时叠加对白字幕","film");
        housePage=put(main,group(false),-2,0,0);
        LinearLayout tabs=put(housePage,group(true),-2,20,0);tabs.setBackground(shape(CARD,16));tabs.setPadding(dp(4),dp(4),dp(4),dp(4));
        t1=put(tabs,btn("设备连接",false,v->tab(false)),44,0,1);
        t2=put(tabs,btn("户型拍摄",false,v->tab(true)),44,0,1);
        devicePage=put(housePage,group(false),-2,0,0);
        mePage=put(main,group(false),-2,0,0);
        account.render(mePage);
        alerts.render(mePage);
        soundPage=put(main,group(false),-2,0,0);
        LinearLayout hero=card(soundPage,16);
        LinearLayout status=put(hero,group(true),-2,0,0);
        put(status,txt("环境声音",14,MUTED,false),-2,0,1);
        level=put(status,txt("麦克风已关闭",13,MUTED,false),-2,0,0);
        soundTitle=put(hero,txt("等待声音",29,BRIGHT,true),-2,12,0);
        soundTitle.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        meter=put(hero,new Meter(),66,4,0);
        detail=label(hero,"本机识别，原始音频留在手机上",13,MUTED,3);
        mic=put(hero,btn("开启声音感知",true,v->{if(active)stopMic();else startMic();}),50,15,0);
        LinearLayout jump=card(soundPage,14);
        label(jump,"快捷操作",17,BRIGHT,0);
        LinearLayout links=put(jump,group(true),-2,12,0);
        put(links,btn("面对面交流",false,v->lens("talk")),47,0,1);
        gap(links,9);
        put(links,btn("提醒设置",false,v->page(3)),47,0,1);
        label(jump,"振动、手电筒、屏幕闪光和模拟手表可在「我的」单独开启。",13,MUTED,12);
        LinearLayout pairingCard=card(devicePage,14);
        LinearLayout line=put(pairingCard,group(true),-2,0,0);
        put(line,txt("家庭声场",18,BRIGHT,true),-2,0,1);
        put(line,btn("设备名",false,v->rename()),44,0,0);
        connection=label(pairingCard,"",14,MUTED,8);
        LinearLayout actions=put(pairingCard,group(true),-2,13,0);
        connect=put(actions,btn("扫码连接",false,v->{if(link==null)camera(0);else disconnect();}),48,0,1);
        gap(actions,10);
        paste=put(actions,btn("粘贴链接",false,v->{if(link==null)paste();else chooseRoom();}),48,0,1);
        LinearLayout position=card(devicePage,14);
        LinearLayout r=put(position,group(true),-2,0,0);
        roomLabel=put(r,txt("位置感知",16,BRIGHT,true),-2,0,1);
        roomAction=put(r,btn("确认位置",true,v->chooseRoom()),46,0,0);
        sensors=label(position,"",13,MUTED,9);
        LinearLayout transcript=card(devicePage,14);
        label(transcript,"全屋消息  ·  本机对话",17,BRIGHT,0);
        voiceStatus=label(transcript,"默认关闭。仅在开启后，才会把说话片段发到配对电脑识别。",13,MUTED,8);
        transcription=put(transcript,btn("开启对话转写",false,v->toggleWords()),46,10,0);
        put(transcript,btn("前往声音感知",false,v->page(0)),44,6,0);
        history=label(transcript,"",15,BRIGHT,10);
        history.setLineSpacing(dp(3),1);
        label(soundPage,"仅在前台采集，切换应用或锁屏后自动停止。",12,MUTED,13);
        put(soundPage,btn("测试本机声音模型",false,v->testModel()),48,14,0);
        videoPage=put(housePage,group(false),-2,0,0);
        LinearLayout c=scanPanel(16);
        label(c,"连接建模任务",18,BRIGHT,0);
        videoHint=label(c,"",14,MUTED,10);
        LinearLayout join=put(c,group(true),-2,14,0);
        videoLink=put(join,btn("扫拍摄码",false,v->camera(0)),48,0,1);
        gap(join,10);put(join,btn("粘贴链接",false,v->paste()),48,0,1);
        c=scanPanel(14);
        put(c,new ScanOverlay(this,true),112,0,0);
        label(c,"连续拍摄多个房间",18,BRIGHT,10);
        label(c,"每间停稳后原地慢转一圈，稍停再过门。楼梯尽量拍到台阶和扶手。全段最长 90 秒，电脑只分析画面。",14,MUTED,10);
        put(c,btn("开始引导拍摄",true,v->camera(1)),50,15,0).setBackground(shape(ScanOverlay.CYAN,12));
        put(c,btn("导入已有环拍视频",false,v->{
            if(!uploading)startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("video/*"),21);
        }),46,9,0);
        c=scanPanel(14);
        label(c,"发送到电脑",18,BRIGHT,0);
        fileInfo=label(c,"",14,MUTED,10);
        videoSend=put(c,btn("确认上传",false,v->upload()),48,14,0);
        put(c,btn("删除手机暂存视频",false,v->{if(!uploading&&movie!=null&&movie.delete()){movie=null;refresh();}}),46,9,0);
        label(videoPage,"拍摄不录音。上传成功后会清除本机暂存视频。",12,MUTED,13);
        tab(false);page(0);refresh();
    }
    void lensCard(String title,String text,String mode){
        LinearLayout c=card(talkPage,15);
        TextView t=put(c,btn(title+"    ›",false,v->lens(mode)),43,0,0);
        t.setBackgroundColor(0);t.setPadding(0,0,0,0);t.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        t.setTextColor(MINT);t.setTextSize(18);
        label(c,text,14,MUTED,3);
        c.setOnClickListener(v->lens(mode));
    }
    void lens(String mode){
        if(uploading||pairing){note("请等待连接或传输完成。");return;}
        startActivity(new Intent(this,LensActivity.class).putExtra("mode",mode));
    }
    void page(int k){
        selected=k;
        LinearLayout[] pages={soundPage,talkPage,housePage,mePage};
        for(int i=0;i<4;i++){
            pages[i].setVisibility(i==k?0:8);
            keys[i].setTextColor(i==k?MINT:MUTED);
            keys[i].setSelected(i==k);
            keys[i].setBackground(shape(i==k?0xff163938:0,14));
            keys[i].setCompoundDrawablesWithIntrinsicBounds(null,new NavIcon(i,i==k?MINT:MUTED),null,null);
        }
        scroll.scrollTo(0,0);alerts.refresh();
    }
    class NavIcon extends android.graphics.drawable.Drawable {
        final int kind;final Paint ink=new Paint(1);
        NavIcon(int i,int color){kind=i;ink.setStyle(Paint.Style.STROKE);ink.setStrokeWidth(1.9f);ink.setStrokeJoin(Paint.Join.ROUND);ink.setStrokeCap(Paint.Cap.ROUND);ink.setColor(color);}
        public void draw(Canvas c){
            c.save();c.translate(getBounds().left,getBounds().top);c.scale(getBounds().width()/24f,getBounds().height()/24f);
            if(kind==0){int[] h={3,6,10,5,2};for(int i=0;i<5;i++)c.drawLine(3+i*4.5f,12-h[i],3+i*4.5f,12+h[i],ink);}
            else if(kind==3){c.drawCircle(12,7,4,ink);c.drawArc(4,14,20,28,180,180,false,ink);}
            else{
                Path p=new Path();
                if(kind==1){p.moveTo(4,3);p.lineTo(20,3);p.lineTo(20,17);p.lineTo(10,17);p.lineTo(4,21);p.close();c.drawLine(8,10,16,10,ink);}
                else{p.moveTo(3,10);p.lineTo(12,3);p.lineTo(21,10);p.lineTo(21,21);p.lineTo(3,21);p.close();c.drawLine(12,15,12,21,ink);}
                c.drawPath(p,ink);
            }
            c.restore();
        }
        public int getIntrinsicWidth(){return dp(22);}
        public int getIntrinsicHeight(){return dp(22);}
        public int getOpacity(){return PixelFormat.TRANSLUCENT;}
        public void setAlpha(int a){ink.setAlpha(a);}
        public void setColorFilter(ColorFilter f){ink.setColorFilter(f);}
    }
    public void onBackPressed(){
        if(selected!=0)page(0);else super.onBackPressed();
    }
    void tab(boolean next){
        page(2);video=next;devicePage.setVisibility(next?8:0);videoPage.setVisibility(next?0:8);
        t1.setBackground(shape(next?0:SURFACE,13));t2.setBackground(shape(next?SURFACE:0,13));
        t1.setTextColor(next?MUTED:MINT);t2.setTextColor(next?ScanOverlay.CYAN:MUTED);
        if(next&&active)stopMic();
    }
    void refresh(){
        boolean paired=link!=null;
        badge.setText(pairing?"正在配对":!paired?(account.link==null?"●  本机模式":"●  账号已登录"):connected?"●  家庭已连接":"●  重连中");
        badge.setTextColor(paired&&!connected?GOLD:MINT);
        if(active&&selected!=0){badge.setText("●  正在聆听 · 停止");badge.setOnClickListener(v->{stopMic();refresh();});}
        else badge.setOnClickListener(null);
        connection.setText(!paired?"在电脑「家庭声场」中点击「连接设备」，用同一 WiFi 下的手机扫码。":nick+"  ·  "+link.origin.substring(8)+(moving?"\n房间待确认，暂停上报。":"\n当前房间  "+rooms[room]));
        connect.setText(paired?"断开连接":"扫码连接");paste.setText(paired?"选择房间":"粘贴链接");
        roomLabel.setText(moving?(motion.steady()?"请确认所在房间":"移动中，请放稳"):"位置感知");
        roomLabel.setTextColor(moving?GOLD:BRIGHT);
        roomAction.setVisibility(moving?0:8);
        sensors.setText(motion.status()+(motion.acc==null&&motion.gyro==null?"\n移动后请手动更换房间。":""));
        videoHint.setText(scan==null?"在电脑「视频建模」中生成手机拍摄码。每个码只能上传一次。":"已关联  "+scan.origin.substring(8)+"\n请在拍摄码有效期内上传。");
        if(!uploading)fileInfo.setText(movie==null?"暂无视频":String.format(Locale.CHINA,"已暂存无声视频  ·  %.1f MB",movie.length()/1e6));
        videoSend.setEnabled(movie!=null&&scan!=null&&!uploading);videoSend.setAlpha(videoSend.isEnabled()?1f:.55f);videoSend.setBackground(shape(videoSend.isEnabled()?0xff0f5878:SURFACE,12));
    }
    void rename(){
        EditText field=new EditText(this);field.setText(nick);field.setSingleLine();field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(16)});
        new AlertDialog.Builder(this).setTitle("设备名").setView(field).setPositiveButton("保存",(d,w)->{
            String s=field.getText().toString().trim();if(!s.isEmpty()){nick=s;getPreferences(0).edit().putString("nick",s).apply();refresh();}
        }).setNegativeButton("取消",null).show();
    }
    void paste(){
        EditText field=new EditText(this);field.setHint("粘贴登录、配对或拍摄链接");field.setSingleLine();field.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        new AlertDialog.Builder(this).setTitle("连接主控").setView(field).setPositiveButton("连接",(d,w)->join(field.getText().toString())).setNegativeButton("取消",null).show();
    }
    void join(String text){
        if(pairing||uploading)return;
        final Link l;
        try{l=new Link(text);}catch(Exception e){note("请使用有效的登录码、配对码或拍摄码。");return;}
        if(l.account){account.login(l);return;}
        if(l.scan){scan=l;tab(true);refresh();return;}
        if(link!=null){note("已配对，请使用视频建模的拍摄码。");return;}
        pairing=true;refresh();
        network.execute(()->{
            try{
                JSONObject data=l.post("/pair",new JSONObject().put("code",l.code));
                l.key=data.getString("key");
                JSONArray names=data.getJSONArray("rooms");
                ui.post(()->{
                    if(isDestroyed())return;
                    pairing=false;connected=true;link=l;room=0;rooms=new String[0];updateRooms(names);tab(false);refresh();sync();
                    if(visible)chooseRoom();
                });
            }catch(Exception e){
                ui.post(()->{pairing=false;refresh();note(e instanceof Link.Expired?"配对码已失效，请重新扫码。":"连接失败，请检查同一 WiFi、证书和电脑主控。");});
            }
        });
    }
    void invalidateRoom(){discardPhrase();moving=true;pending=null;refresh();sync();}
    void updateRooms(JSONArray data){
        String[] next=new String[data.length()];for(int i=0;i<next.length;i++)next[i]=data.optString(i);
        if(!Arrays.equals(rooms,next)){rooms=next;room=0;invalidateRoom();}
    }
    void chooseRoom(){
        if(!motion.steady()){note("请将手机放稳约两秒后确认。");return;}
        final String[] current=rooms;
        new AlertDialog.Builder(this).setTitle("手机现在放在哪个房间？").setItems(current,(d,i)->{
            if(current!=rooms||link==null)return;
            if(!motion.steady()){note("检测到移动，请放稳后再次确认。");return;}
            discardPhrase();motion.reset();room=i;moving=false;pending=null;acceptAfter=SystemClock.elapsedRealtime()+1100;refresh();sync();
        }).setNegativeButton("稍后确认",null).show();
    }
    void disconnect(){
        Link old=link;link=null;setCaptions(false);connected=false;moving=false;pending=null;stopMic();refresh();
        if(old!=null)network.execute(()->{try{old.post("/sync",new JSONObject().put("key",old.key).put("exit",true));}catch(Exception ignored){}});
    }
    void sync(){
        if(link==null||busy)return;
        Link l=link;busy=true;
        final JSONObject msg=new JSONObject();
        try{
            msg.put("caption",captions).put("key",l.key).put("name",nick).put("room",room).put("active",active&&!moving).put("moving",moving).put("level",db);
            if(pending!=null&&active&&!moving)msg.put("event",new JSONObject().put("label",pending.label).put("score",pending.score).put("snr",pending.snr));
            pending=null;
        }catch(JSONException e){busy=false;return;}
        network.execute(()->{
            try{
                JSONObject result=l.post("/sync",msg);JSONArray names=result.getJSONArray("rooms");
                ui.post(()->{busy=false;if(link==l&&!isDestroyed()){
                    connected=true;updateRooms(names);refresh();
                    if(captions&&msg.optBoolean("caption")){
                        readOwn(result);
                        if(active&&!moving&&room==msg.optInt("room")&&msg.optBoolean("active")){
                            String next=result.optString("ticket","");
                            if(!next.equals(token)){discardPhrase();token=next;if(!token.isEmpty())voiceStatus.setText("正在等待说话声 · 语气供参考");}
                        }
                    }
                    if(captions!=msg.optBoolean("caption")||moving!=msg.optBoolean("moving")||(active&&!moving)!=msg.optBoolean("active"))sync();
                }});
            }catch(Exception e){
                ui.post(()->{busy=false;if(link==l&&!isDestroyed()){
                    connected=false;discardPhrase();
                    if(e instanceof Link.Expired){link=null;setCaptions(false);moving=false;stopMic();note("主控已解除配对，请重新扫码。");}
                    pending=null;refresh();
                }});
            }
        });
    }
    boolean ask(String permission,int request){
        if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED)return false;
        granting=true;requestPermissions(new String[]{permission},request);return true;
    }
    public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        granting=false;
        if(request==31){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)alerts.light.setChecked(true);
            else note("未获得相机权限，手电筒提醒已关闭。");
            return;
        }
        if(results.length==0||results[0]!=PackageManager.PERMISSION_GRANTED){note(request==10?"未开启麦克风权限。":"未开启相机权限，可粘贴配对链接。");return;}
        if(request==10){if(visible)startMic();else micRequested=true;}else camera(cameraMode);
    }
    void startMic(){
        if(active||ask(Manifest.permission.RECORD_AUDIO,10))return;
        active=true;int id=++generation;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        soundTitle.setText("正在聆听");mic.setText("停止声音感知");sync();
        task=audio.submit(()->{
            try(Listener engine=new Listener(getApplicationContext())){
                engine.listen((s,frame)->ui.post(()->{
                    if(id!=generation||!active)return;
                    collect(s,frame);db=s.db;meter.update(db,true);level.setText(db+" dBFS");
                    soundTitle.setText(s.label);
                    boolean priority=account.stars.contains(s.label);
                    soundTitle.setTextColor(priority?GOLD:BRIGHT);
                    if(s.score>=.22){
                        alerts.emit(s.label,false);account.record(s);
                    }
                    detail.setText((s.score>=.22?"置信度 "+Math.round(s.score*100)+"%   ·   ":"")+(moving?"位置待确认":connected?(captions?"对话转写已开启":"已连接家庭声场"):"仅本机识别"));
                    if(s.score>=.22&&link!=null&&!moving&&connected&&SystemClock.elapsedRealtime()>acceptAfter){pending=s;sync();}
                }));
            }catch(Exception|LinkageError e){ui.post(()->{if(id==generation){stopMic();note("无法采集，请检查麦克风占用或运行模型测试。");}});}
        });
    }
    void stopMic(){
        discardPhrase();if(captions)voiceStatus.setText("麦克风已关闭，重新开启声音感知后继续转写。");generation++;if(task!=null)task.cancel(true);task=null;active=false;db=-96;pending=null;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        alerts.stop();mic.setText("开启声音感知");soundTitle.setText("等待声音");soundTitle.setTextColor(BRIGHT);level.setText("麦克风已关闭");meter.update(-96,false);detail.setText("本机识别，原始音频留在手机上");sync();
    }
    void testModel(){
        if(active){note("请先停止声音感知。");return;}
        int id=++generation;detail.setText("正在用合成音测试本机模型…");
        audio.execute(()->{
            try(Listener engine=new Listener(getApplicationContext())){
                Listener.Sound s=engine.test();
                ui.post(()->{if(generation==id){soundTitle.setText(s.label);detail.setText("测试音推理完成  ·  521 类  ·  未上报");}});
            }catch(Exception|LinkageError e){android.util.Log.e("SWJ","Model",e);ui.post(()->detail.setText("模型不可用，请检查设备兼容性。"));}
        });
    }
    void camera(int mode){
        if(uploading||pairing)return;
        cameraMode=mode;
        if(ask(Manifest.permission.CAMERA,11))return;
        startActivityForResult(new Intent(this,CaptureActivity.class).putExtra("mode",mode),20);
    }
    protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(result!=RESULT_OK||data==null)return;
        if(request==21&&data.getData()!=null){
            uploading=true;refresh();fileInfo.setText("正在提取无声视频…");
            transfer.execute(()->{
                try{
                    File saved=VideoImport.copy(this,data.getData());
                    ui.post(()->{movie=saved;uploading=false;refresh();note("已导入，仅保留画面。");});
                }catch(Exception e){ui.post(()->{uploading=false;refresh();note("请使用 4 至 90 秒、450 MiB 以内的标准 MP4 视频。");});}
            });
            return;
        }
        if(request!=20)return;
        if(data.hasExtra("qr"))join(data.getStringExtra("qr"));
        else{movie=new File(getCacheDir(),"room.mp4");refresh();}
    }
    void upload(){
        if(movie==null||scan==null||uploading)return;
        Link target=scan;File file=movie;
        new AlertDialog.Builder(this).setTitle("上传无声户型视频？").setMessage("接收电脑  "+target.origin.substring(8)+"\n请确认接收地址属于你的电脑。").setNegativeButton("取消",null).setPositiveButton("上传",(d,w)->{
            uploading=true;refresh();
            transfer.execute(()->{
                try(FileInputStream in=new FileInputStream(file)){
                    target.send("/scan/upload",in,file.length(),pct->ui.post(()->fileInfo.setText("正在上传  "+pct+"%")));
                    boolean deleted=file.delete();
                    ui.post(()->{uploading=false;scan=null;if(deleted)movie=null;refresh();note("已交给电脑建模，请在网页查看进度。");});
                }catch(Exception e){ui.post(()->{uploading=false;scan=null;refresh();note("上传失败，视频已保留。请检查电脑并刷新拍摄码。");});}
            });
        }).show();
    }
    protected void onResume(){super.onResume();visible=true;alerts.refresh();account.tick();motion.start();refresh();sync();if(micRequested){micRequested=false;startMic();}}
    protected void onPause(){
        visible=false;alerts.stop();motion.stop();
        if(!granting&&link!=null)moving=true;
        if(active)stopMic();else sync();
        super.onPause();
    }
    protected void onDestroy(){
        alerts.stop();if(account.link!=null)account.logout();
        if(link!=null)disconnect();
        ui.removeCallbacksAndMessages(null);network.shutdown();audio.shutdownNow();transfer.shutdownNow();words.shutdownNow();super.onDestroy();
    }
}
