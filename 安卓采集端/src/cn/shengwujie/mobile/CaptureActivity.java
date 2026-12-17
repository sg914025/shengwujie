// 张轩博 · 本地扫码与无声建模视频
package cn.shengwujie.mobile;
import android.content.*;
import android.graphics.*;
import android.hardware.Camera;
import android.hardware.*;
import android.media.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

@SuppressWarnings("deprecation")
public final class CaptureActivity extends Panel implements SurfaceHolder.Callback,SensorEventListener {
    final Handler ui=new Handler(Looper.getMainLooper());
    final ExecutorService decoder=Executors.newSingleThreadExecutor();
    SensorManager sensors;
    Sensor gyro;
    SurfaceView preview;
    ScanOverlay overlay;
    TextView info,action,guide;
    ProgressBar progress;
    Camera camera;
    Camera.Size videoSize;
    int angle,width,height;
    boolean recording,video,decoding,open,finished;
    float speed,turn,low,high;
    long last,frame,started;
    MediaRecorder recorder;
    File part;
    protected void onCreate(Bundle b){
        super.onCreate(b);
        video=getIntent().getIntExtra("mode",0)==1;
        part=new File(getCacheDir(),"capture.part");
        sensors=(SensorManager)getSystemService(SENSOR_SERVICE);
        gyro=sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root=new FrameLayout(this);setContentView(root);
        preview=new SurfaceView(this);
        root.addView(preview,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        preview.getHolder().addCallback(this);
        if(video){
            overlay=new ScanOverlay(this,false);
            root.addView(overlay,new FrameLayout.LayoutParams(-1,-1));
        }
        LinearLayout top=group(false);
        root.addView(top,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        top.setBackgroundColor(0xf003182b);top.setPadding(dp(20),dp(18),dp(20),dp(18));
        label(top,video?"户型拍摄":"扫描连接码",22,BRIGHT,0);
        info=label(top,video?"竖握手机，拍到地面与墙角":"请对准网页上的配对码或拍摄码",14,ScanOverlay.CYAN,8);
        if(!video){
            View frameView=new View(this);
            android.graphics.drawable.GradientDrawable border=shape(0,22);
            border.setStroke(dp(2),ScanOverlay.CYAN);frameView.setBackground(border);
            int side=(int)(getResources().getDisplayMetrics().widthPixels*.72);
            root.addView(frameView,new FrameLayout.LayoutParams(side,side,Gravity.CENTER));
        }
        LinearLayout bottom=group(false);
        root.addView(bottom,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
        bottom.setBackgroundColor(0xf503182b);bottom.setPadding(dp(20),dp(18),dp(20),dp(18));
        guide=label(bottom,video?"每间慢转一圈，稍停后再走向下一间":"无法扫码时，可返回并粘贴配对链接。",15,BRIGHT,0);
        if(video){
            progress=put(bottom,new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal),12,10,0);progress.setMax(90);progress.setProgressTintList(android.content.res.ColorStateList.valueOf(ScanOverlay.CYAN));
            action=put(bottom,btn("开始录像",true,v->{
                if(!recording){record();return;}
                if(SystemClock.elapsedRealtime()-started<4300){note("请转满一圈，至少录制 5 秒。");return;}
                if(gyro!=null&&high-low<4.68f){
                    new android.app.AlertDialog.Builder(this).setTitle("还没转满一圈").setMessage("建议保持同一方向慢转到起点。画面不全可能无法建模。").setPositiveButton("继续拍摄",null).setNegativeButton("结束并暂存",(d,i)->end(true)).show();
                }else end(true);
            }),52,14,0);
            action.setBackground(shape(ScanOverlay.CYAN,12));
        }
        put(bottom,btn("取消",false,v->finish()),46,10,0);
    }
    protected void onResume(){
        super.onResume();open=true;
        if(video&&gyro!=null)sensors.registerListener(this,gyro,SensorManager.SENSOR_DELAY_GAME);
        if(preview.getHolder().getSurface().isValid())setup();
    }
    public void surfaceCreated(SurfaceHolder s){if(open)setup();}
    public void surfaceChanged(SurfaceHolder s,int fmt,int w,int h){}
    public void surfaceDestroyed(SurfaceHolder s){release();}
    Camera.Size size(List<Camera.Size> list){
        return Collections.min(list,Comparator.comparingDouble(s->Math.abs(s.width-1280)+Math.abs(s.height-720)*2));
    }
    void setup(){
        if(camera!=null||finished)return;
        try{
            Camera.CameraInfo ci=new Camera.CameraInfo();
            int id=0;for(;id<Camera.getNumberOfCameras();id++){Camera.getCameraInfo(id,ci);if(ci.facing==Camera.CameraInfo.CAMERA_FACING_BACK)break;}
            camera=Camera.open(id);angle=ci.orientation;camera.setDisplayOrientation(angle);
            Camera.Parameters p=camera.getParameters();
            Camera.Size s=size(p.getSupportedPreviewSizes());
            videoSize=p.getSupportedVideoSizes()==null?s:size(p.getSupportedVideoSizes());
            width=s.width;height=s.height;p.setPreviewSize(width,height);p.setPreviewFormat(ImageFormat.NV21);
            List<String> modes=p.getSupportedFocusModes();
            String focus=video?"continuous-video":"continuous-picture";
            if(modes.contains(focus))p.setFocusMode(focus);
            if(video&&p.isVideoStabilizationSupported())p.setVideoStabilization(true);
            camera.setParameters(p);
            int w=getResources().getDisplayMetrics().widthPixels;
            preview.setLayoutParams(new FrameLayout.LayoutParams(w,(angle%180==90?w*width/height:w*height/width),Gravity.CENTER));
            camera.setPreviewDisplay(preview.getHolder());camera.setPreviewCallback(this::process);camera.startPreview();
        }catch(Exception e){android.util.Log.w("SWJ","camera",e);note("后置相机不可用，请检查相机是否被占用。");finish();}
    }
    void process(byte[] bytes,Camera cam){
        long now=SystemClock.elapsedRealtime();
        if(finished||bytes==null||decoding||now-frame<240)return;
        frame=now;
        if(video)return;
        decoding=true;
        decoder.execute(()->{
            String result=null;
            try{
                PlanarYUVLuminanceSource src=new PlanarYUVLuminanceSource(bytes,width,height,0,0,width,height,false);
                result=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(src))).getText();
            }catch(Exception ignored){}
            final String value=result;
            ui.post(()->{
                decoding=false;
                if(value==null||finished||!open)return;
                if(!Link.INVITE.matcher(value).matches()){info.setText("请使用声无界最新生成的二维码");return;}
                finished=true;setResult(RESULT_OK,new Intent().putExtra("qr",value));finish();
            });
        });
    }
    void record(){
        if(camera==null)return;
        try{
            camera.setPreviewCallback(null);
            camera.unlock();
            recorder=new MediaRecorder();recorder.setCamera(camera);recorder.setVideoSource(MediaRecorder.VideoSource.CAMERA);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setVideoSize(videoSize.width,videoSize.height);
            recorder.setVideoEncodingBitRate(5500000);
            recorder.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
            recorder.setOrientationHint(angle);recorder.setPreviewDisplay(preview.getHolder().getSurface());
            recorder.setOutputFile(part.getAbsolutePath());recorder.prepare();recorder.start();
            started=SystemClock.elapsedRealtime();recording=true;
            action.setText("结束并暂存");action.setBackground(shape(ScanOverlay.ORANGE,12));tick.run();
        }catch(Exception e){android.util.Log.e("SWJ","record",e);note("无法录像，请检查相机和存储空间。");release();finish();}
    }
    final Runnable tick=new Runnable(){
        public void run(){
            if(!recording)return;
            int sec=(int)((SystemClock.elapsedRealtime()-started)/1000);
            if(sec>=89){end(true);return;}
            progress.setProgress(sec);
            overlay.sweep=gyro==null?sec*4:Math.min(360,Math.round((high-low)*57.296f));overlay.invalidate();
            info.setText(String.format(Locale.CHINA,"录制中  %02d:%02d  /  01:30",sec/60,sec%60)+(gyro==null?"  ·  无陀螺仪":"  ·  辅助转角约 "+Math.min(360,Math.round((high-low)*57.296f))+"°"));
            guide.setText(speed>.65?"转动过快，请放慢速度":high-low>6.02?"转完稍停，再过门或上下楼。每间慢转一圈":sec<6?"保持镜头水平，从门框开始原地慢转":"沿同一方向慢转一圈，回到起始画面");
            guide.setTextColor(speed>.65?GOLD:ScanOverlay.CYAN);
            ui.postDelayed(this,200);
        }
    };
    void end(boolean save){
        if(!recording)return;
        recording=false;finished=true;ui.removeCallbacks(tick);
        boolean ok=false;
        try{recorder.stop();ok=true;}catch(Exception ignored){}
        recorder.release();recorder=null;
        if(save){
            if(ok&&part.length()>1024&&part.renameTo(new File(getCacheDir(),"room.mp4")))setResult(RESULT_OK,new Intent());
            else note("录像太短或保存失败，请重新拍摄。");
            finish();
        }
        part.delete();
    }
    public void onSensorChanged(SensorEvent e){
        float[] v=e.values;
        speed=(float)Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);
        if(recording&&last>0){
            turn+=v[1]*Math.min(.1f,(e.timestamp-last)*1e-9f);
            low=Math.min(low,turn);high=Math.max(high,turn);
        }
        last=e.timestamp;
    }
    public void onAccuracyChanged(Sensor sensor,int accuracy){}
    void release(){
        if(recording){end(false);finish();}
        if(recorder!=null){recorder.release();recorder=null;part.delete();}
        if(camera!=null){try{camera.setPreviewCallback(null);}catch(RuntimeException ignored){}camera.release();camera=null;}
    }
    protected void onPause(){open=false;sensors.unregisterListener(this);release();super.onPause();}
    protected void onDestroy(){decoder.shutdownNow();super.onDestroy();}
}
