// 声无界 · 本地 AR 字幕与系统语音适配 · 张轩博
package cn.shengwujie.mobile;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.speech.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.*;
import android.view.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class LensActivity extends Panel {
    static final String ORIGIN="https://lens.invalid";
    final Handler handler=new Handler(Looper.getMainLooper());
    final ExecutorService worker=Executors.newSingleThreadExecutor();
    WebView web;
    Alerts alerts;
    PermissionRequest camera;
    ValueCallback<Uri[]> chooser;
    volatile boolean visible;
    boolean requesting,ready,ambient;
    SpeechRecognizer recognizer;
    TextToSpeech tts;
    Future<?> listening;
    int current=-1,waiting=-1;
    protected void onCreate(Bundle saved){
        super.onCreate(saved);
        alerts=new Alerts(this);web=new WebView(this);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setBackgroundColor(BG);
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return true;}
            public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                Uri uri=req.getUrl();
                String path=uri.getPath();
                if(ORIGIN.equals(uri.getScheme()+"://"+uri.getAuthority())&&path!=null&&
                    path.matches("/(ar[.](html|js|css)|sign[.](js|css)|sign-(engine|avatar)[.]js|vendor/(vue[.]global[.]prod|icons|three[.]min|vision_bundle)[.]js|vendor/(hand|pose|face)[.]task|vendor/vision_wasm_(nosimd_)?internal[.](js|wasm)|assets/(ar-meeting|cafe|train)[.]png|assets/story[.]mp4)")){
                    String type=path.endsWith(".html")?"text/html":path.endsWith(".mp4")?"video/mp4":path.endsWith(".png")?"image/png":path.endsWith(".css")?"text/css":"text/javascript";
                    if(path.endsWith(".wasm"))type="application/wasm";
                    if(path.endsWith(".task"))type="application/octet-stream";
                    try{return new WebResourceResponse(type,type.startsWith("text/")?"UTF-8":null,getAssets().open("lens"+path));}catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,null);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            public void onPermissionRequest(PermissionRequest p){
                if(!visible||requesting||!(ORIGIN+"/").equals(p.getOrigin().toString())||
                    !Arrays.asList(p.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){p.deny();return;}
                camera=p;
                if(!ask(Manifest.permission.CAMERA,41))grantCamera(true);
            }
            public void onPermissionRequestCanceled(PermissionRequest p){if(camera==p)camera=null;}
            public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=cb;
                boolean movie=Arrays.toString(params.getAcceptTypes()).contains("video");
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(movie?"video/*":"*/*");
                try{startActivityForResult(i,43);}catch(ActivityNotFoundException e){chooser=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"SwjLens");
        setContentView(web);
        String mode=getIntent().getStringExtra("mode");
        web.loadUrl(ORIGIN+"/ar.html#"+("film".equals(mode)||"talk".equals(mode)?mode:"meet"));
        tts=new TextToSpeech(this,status->{if(tts!=null&&status==TextToSpeech.SUCCESS)ready=tts.setLanguage(Locale.SIMPLIFIED_CHINESE)>=0;});
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){
            public void onStart(String id){}
            public void onDone(String id){complete(id,false);}
            public void onError(String id){complete(id,true);}
            private void complete(String id,boolean failed){
                if(id!=null&&id.matches("[0-9]+"))handler.post(()->js("voiceEnded("+id+","+failed+")"));
            }
        });
    }
    protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==43&&chooser!=null){
            Uri u=result==RESULT_OK&&data!=null?data.getData():null;
            chooser.onReceiveValue(u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);
            chooser=null;
        }
    }
    boolean ask(String permission,int request){
        if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED)return false;
        requesting=true;requestPermissions(new String[]{permission},request);return true;
    }
    void grantCamera(boolean ok){
        if(camera==null)return;
        if(ok)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else camera.deny();
        camera=null;
    }
    public void onRequestPermissionsResult(int request,String[] perms,int[] results){
        requesting=false;
        boolean ok=results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED;
        if(request==41)grantCamera(ok);
        if(request==42&&current!=-1){
            if(!ok)error(current,"麦克风权限未开启，可使用文字或视频字幕");
            else if(visible)begin(current);else waiting=current;
        }
    }
    void js(String code){if(web!=null)web.evaluateJavascript("window.lensUI && window.lensUI."+code,null);}
    void result(int id,String kind,String text){
        if(id==current&&visible&&ambient&&"line".equals(kind))alerts.emit(text,false);
        if(id==current&&web!=null)js("result("+id+",'"+kind+"',"+JSONObject.quote(text)+")");
    }
    void error(int id,String msg){if(id==current){result(id,"error",msg);stopAudio();}}
    void stopAudio(){
        current=waiting=-1;
        if(listening!=null){listening.cancel(true);listening=null;}
        if(recognizer!=null){SpeechRecognizer old=recognizer;recognizer=null;old.cancel();old.destroy();}
    }
    void begin(int id){
        if(!visible||current!=id)return;
        if(ambient){
            listening=worker.submit(()->{
                try(Listener engine=new Listener(getApplicationContext())){
                    engine.listen((s,samples)->{if(s.score>=.22)handler.post(()->result(id,"line",s.label));});
                }catch(Exception|LinkageError ex){handler.post(()->error(id,"无法启用本机声音模型，请检查麦克风"));}
            });
            return;
        }
        try{
            if(Build.VERSION.SDK_INT>=31&&SpeechRecognizer.isOnDeviceRecognitionAvailable(this))
                recognizer=SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
            else if(SpeechRecognizer.isRecognitionAvailable(this))recognizer=SpeechRecognizer.createSpeechRecognizer(this);
            else{error(id,"未找到系统语音识别服务，请安装中文语音服务或使用电脑端");return;}
            Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE,"zh-CN").putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true);
            recognizer.setRecognitionListener(new RecognitionListener(){
                void restart(){handler.postDelayed(()->{
                    if(id!=current||recognizer==null||!visible)return;
                    try{recognizer.startListening(intent);}catch(Exception e){error(id,"请重新开启语音识别");}
                },450);}
                void send(Bundle b,String kind){
                    ArrayList<String> matches=b==null?null:b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if(matches!=null&&!matches.isEmpty())result(id,kind,matches.get(0));
                }
                public void onResults(Bundle b){send(b,"line");restart();}
                public void onPartialResults(Bundle b){send(b,"partial");}
                public void onError(int code){
                    if(code==SpeechRecognizer.ERROR_NO_MATCH||code==SpeechRecognizer.ERROR_SPEECH_TIMEOUT)restart();
                    else error(id,"系统转写不可用，请检查麦克风和中文语音包");
                }
                public void onReadyForSpeech(Bundle b){}
                public void onBeginningOfSpeech(){}
                public void onEndOfSpeech(){}
                public void onEvent(int type,Bundle b){}
                public void onRmsChanged(float db){}
                public void onBufferReceived(byte[] bytes){}
            });
            recognizer.startListening(intent);
        }catch(Exception ex){error(id,"无法连接系统语音服务");}
    }
    // 视频经 WebView 本地桥逐帧传递。句子任务和语音采集分开调度。
    final ExecutorService sentences=Executors.newSingleThreadExecutor();
    Future<?> inference;
    byte[][] packet;
    int frameIndex;
    volatile int signRequest=-1;
    boolean slowFast;
    synchronized void cancelSentence(){
        signRequest=-1;packet=null;
        if(inference!=null){inference.cancel(true);inference=null;}
    }
    void signCallback(int id,String data){
        handler.post(()->{if(id==signRequest&&visible)js("sentenceResult("+id+","+data+")");});
    }
    synchronized boolean beginSentence(int id,int count,boolean enhanced){
        if(id<0||count<12||count>150||!visible)return false;
        cancelSentence();slowFast=enhanced;signRequest=id;packet=new byte[count][];frameIndex=0;return true;
    }
    synchronized boolean addFrame(int id,int n,String b64){
        if(id!=signRequest||packet==null||frameIndex!=n||n>=packet.length||
                b64==null||b64.length()!=CslEngine.SIZE/3*4)return false;
        try{
            byte[] frame=android.util.Base64.decode(b64,android.util.Base64.NO_WRAP);
            if(frame.length!=CslEngine.SIZE)return false;
            packet[frameIndex++]=frame;
            if(frameIndex==packet.length){
                final boolean enhanced=slowFast;final byte[][] frames=packet;packet=null;
                inference=sentences.submit(()->{
                    try{
                        CslEngine model=new CslEngine(getApplicationContext(),enhanced);
                        JSONObject data=model.analyze(frames,value->signCallback(id,"{progress:"+value+"}"));
                        if(id==signRequest)signCallback(id,data.toString());
                    }catch(InterruptedException interrupted){Thread.currentThread().interrupt();}
                    catch(Exception|LinkageError|OutOfMemoryError e){
                        android.util.Log.w("SoundCSL","Inference failed: "+e.getClass().getSimpleName());
                        signCallback(id,"{error:'手机本地推理失败，请缩短视频或改用 CorrNet。'}");
                    }
                });
            }
            return true;
        }catch(RuntimeException e){cancelSentence();return false;}
    }
    final class Bridge{
        @JavascriptInterface public boolean cslBegin(int id,int count,boolean enhanced){return beginSentence(id,count,enhanced);}
        @JavascriptInterface public boolean cslFrame(int id,int n,String data){return addFrame(id,n,data);}
        @JavascriptInterface public void cslCancel(){cancelSentence();}
        @JavascriptInterface public void listen(boolean sound,int id){handler.post(()->{
            if(!visible||web==null)return;
            stopAudio();current=id;ambient=sound;
            if(requesting)error(id,"请在授权结束后重新开始");
            else if(!ask(Manifest.permission.RECORD_AUDIO,42))begin(id);
        });}
        @JavascriptInterface public void stop(){handler.post(()->stopAudio());}
        @JavascriptInterface public void speak(String text,int token){handler.post(()->{
            if(!visible||text==null||text.length()>TextToSpeech.getMaxSpeechInputLength()||!ready||tts==null||
                    tts.speak(text,TextToSpeech.QUEUE_FLUSH,null,Integer.toString(token))==TextToSpeech.ERROR)
                js("voiceEnded("+token+",true)");
        });}
        @JavascriptInterface public void silence(){handler.post(()->{if(tts!=null)tts.stop();});}
        @JavascriptInterface public void copy(String text){handler.post(()->{
            if(visible&&text!=null&&text.length()<180000)getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("声无界",text));
        });}
        @JavascriptInterface public void exit(){handler.post(()->finish());}
    }
    public void onBackPressed(){if(web!=null)web.evaluateJavascript("if(window.lensUI) lensUI.close(); else SwjLens.exit()",null);else finish();}
    protected void onResume(){
        super.onResume();visible=true;web.onResume();
        if(waiting!=-1){int id=waiting;waiting=-1;begin(id);}
    }
    protected void onPause(){
        visible=false;alerts.stop();cancelSentence();
        if(!requesting){js("hide()");stopAudio();if(tts!=null)tts.stop();web.onPause();}
        super.onPause();
    }
    protected void onStop(){super.onStop();stopAudio();js("hide()");}
    protected void onDestroy(){
        cancelSentence();sentences.shutdownNow();stopAudio();worker.shutdownNow();grantCamera(false);
        if(tts!=null){tts.shutdown();tts=null;}
        if(chooser!=null)chooser.onReceiveValue(null);
        web.removeJavascriptInterface("SwjLens");web.destroy();web=null;
        handler.removeCallbacksAndMessages(null);super.onDestroy();
    }
}
