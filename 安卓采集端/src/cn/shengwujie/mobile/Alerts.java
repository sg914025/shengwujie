// 声无界 · 张轩博 · 前台提醒与模拟手表
package cn.shengwujie.mobile;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.drawable.GradientDrawable;
import android.hardware.camera2.*;
import android.os.*;
import android.view.View;
import android.widget.*;
import java.util.*;

final class Alerts {
    final Panel a;
    final SharedPreferences settings;
    final Handler ui=new Handler(Looper.getMainLooper());
    final CameraManager cameras;
    final Vibrator vibrator;
    String torch,owned;
    long last;
    View edge;
    TextView face;
    Switch light;
    Alerts(Panel panel){
        a=panel;settings=a.getSharedPreferences("alerts",0);
        cameras=a.getSystemService(CameraManager.class);
        vibrator=a.getSystemService(Vibrator.class);
        try{
            for(String id:cameras.getCameraIdList()){
                CameraCharacteristics c=cameras.getCameraCharacteristics(id);
                if(Boolean.TRUE.equals(c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE))&&
                   Integer.valueOf(CameraCharacteristics.LENS_FACING_BACK).equals(c.get(CameraCharacteristics.LENS_FACING))){torch=id;break;}
            }
        }catch(Exception ignored){}
    }
    boolean on(String key){return settings.getBoolean(key,false);}
    void toggle(LinearLayout box,String key,String name,boolean enabled){
        Switch s=new Switch(a);s.setText(name+(enabled?"":" · 设备不支持"));s.setTextColor(Panel.BRIGHT);s.setTextSize(15);
        s.setEnabled(enabled);s.setChecked(enabled&&on(key));
        if(key.equals("torch"))light=s;
        s.setOnCheckedChangeListener((v,checked)->{
            if(key.equals("torch")&&checked&&a.checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){
                ((MainActivity)a).ask(Manifest.permission.CAMERA,31);v.setChecked(false);return;
            }
            settings.edit().putBoolean(key,checked).apply();
            if(key.equals("watch")){
                settings.edit().remove("watchLine").apply();refresh();
            }
            if(!checked)stop();
        });
        a.put(box,s,49,0,0);
    }
    void render(LinearLayout parent){
        LinearLayout box=a.card(parent,15);
        a.label(box,"声音提醒",18,Panel.BRIGHT,0);
        a.label(box,"前台感知到声音时提醒，连续事件至少间隔 7 秒。对闪光敏感请保持关闭。",13,Panel.MUTED,7);
        toggle(box,"vibe","振动",vibrator!=null&&vibrator.hasVibrator());
        toggle(box,"torch","手电筒闪烁",torch!=null);
        toggle(box,"edge","屏幕边缘闪光",true);
        a.put(box,a.btn("测试门铃提醒",true,v->emit("门铃声",true)),48,8,0);
        LinearLayout watch=a.card(parent,15);
        a.label(watch,"穿戴设备",18,Panel.BRIGHT,0);
        toggle(watch,"watch","连接模拟手表",true);
        face=a.txt("",17,Panel.MINT,true);face.setGravity(android.view.Gravity.CENTER);
        GradientDrawable outline=a.shape(0xff071320,34);outline.setStroke(a.dp(4),0xff456174);
        face.setBackground(outline);face.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(a.dp(168),a.dp(152));lp.gravity=android.view.Gravity.CENTER_HORIZONTAL;
        lp.topMargin=a.dp(6);watch.addView(face,lp);
        a.label(watch,"本机模拟接收声音通知，不连接真实手表。",13,Panel.MUTED,12);refresh();
    }
    void refresh(){
        if(face!=null)face.setText(on("watch")?settings.getString("watchLine","模拟手表\n等待声音"):"模拟手表\n未连接");
    }
    void emit(String label,boolean test){
        if(a.isFinishing()||a.isDestroyed())return;
        long now=SystemClock.elapsedRealtime();
        if(last>0&&now-last<7000){if(test)a.note("请稍候再测试。");return;}
        last=now;
        if(on("watch")){
            String time=new java.text.SimpleDateFormat("HH:mm:ss",Locale.CHINA).format(new Date());
            settings.edit().putString("watchLine",time+"\n"+label+"\n"+(test?"测试提醒":"声音感知")).apply();refresh();
        }
        if(on("vibe")&&vibrator!=null&&vibrator.hasVibrator()){
            try{vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0,150,110,170},-1));}
            catch(RuntimeException e){a.note("振动不可用，请检查系统设置。");}
        }
        if(on("edge")){
            if(edge==null){
                edge=new View(a);edge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
                GradientDrawable ribbon=a.shape(0x196fffe1,12);ribbon.setStroke(a.dp(7),0xff70ffe0);edge.setBackground(ribbon);
                a.addContentView(edge,new FrameLayout.LayoutParams(-1,-1));
            }
            edge.animate().cancel();edge.setAlpha(0);edge.setVisibility(View.VISIBLE);
            edge.animate().alpha(1).setDuration(220).withEndAction(()->edge.animate().alpha(0).setDuration(640).start()).start();
        }
        if(on("torch")&&torch!=null){
            try{
                cameras.setTorchMode(torch,true);owned=torch;ui.postDelayed(this::off,420);
            }catch(Exception e){a.note("闪光灯不可用，请检查相机权限或占用情况。");}
        }
        if(test&&!on("vibe")&&!on("edge")&&!on("watch")&&!on("torch"))a.note("请先开启一种提醒或连接模拟手表。");
        else if(test&&on("watch"))a.note("模拟手表收到门铃提醒");
    }
    void off(){
        if(owned!=null)try{cameras.setTorchMode(owned,false);owned=null;}catch(Exception e){a.note("请检查手电筒是否关闭。");}
    }
    void stop(){
        ui.removeCallbacksAndMessages(null);off();
        if(edge!=null){edge.animate().cancel();edge.setVisibility(View.GONE);}
        if(vibrator!=null&&on("vibe"))try{vibrator.cancel();}catch(Exception ignored){}
    }
}
