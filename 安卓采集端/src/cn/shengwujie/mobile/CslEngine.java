// 声无界 · 张轩博 · CorrNet CSL-Daily 分段离线推理
package cn.shengwujie.mobile;

import ai.onnxruntime.*;
import android.content.Context;
import java.io.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class CslEngine {
    static final int SIDE=224, AREA=SIDE*SIDE, SIZE=AREA*3, FEAT=256*14*14;
    static final int STEP=24, HALO=8, BATCH=6;
    final Context ctx;
    final boolean enhanced;
    final String directory;
    final JSONObject hashes;
    final JSONArray words;
    final OrtEnvironment env=OrtEnvironment.getEnvironment();
    interface Progress { void report(int value); }
    CslEngine(Context context,boolean enhanced) throws Exception {
        this.enhanced=enhanced;directory=enhanced?"m2etp/":"csl/";
        ctx=context.getApplicationContext();
        hashes=new JSONObject(text("manifest.json"));words=new JSONArray(text("words.json"));
        if(words.length()!=2001)throw new IOException("CSL vocabulary");
    }
    String text(String name)throws Exception{
        try(InputStream s=ctx.getAssets().open(directory+name);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[8192];int n;while((n=s.read(b))>0)out.write(b,0,n);
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    // ONNX Runtime 按路径读文件，避免在 Java 堆中创建整份权重副本。
    private File weights(String key)throws Exception{
        File dir=ctx.getCodeCacheDir(),dest=new File(dir,key+"-"+hashes.getString(key)+".onnx");
        if(dest.isFile())return dest;
        File tmp=File.createTempFile("swj-model",".tmp",dir);
        try{
            try(InputStream s=ctx.getAssets().open(directory+key+".onnx");OutputStream out=new FileOutputStream(tmp)){
                byte[] b=new byte[131072];int n;
                while((n=s.read(b))>0){check();out.write(b,0,n);}
            }
            if(!tmp.renameTo(dest)&&!dest.isFile())throw new IOException("model cache");
            return dest;
        }finally{if(tmp.exists())tmp.delete();}
    }
    private static void check()throws InterruptedException{
        if(Thread.currentThread().isInterrupted())throw new InterruptedException();
    }
    static FloatBuffer direct(int count){
        return ByteBuffer.allocateDirect(count*4).order(ByteOrder.nativeOrder()).asFloatBuffer();
    }
    final class Stage implements AutoCloseable{
        final OrtSession session;
        final String input;
        final OrtSession.SessionOptions options=new OrtSession.SessionOptions();
        Stage(String name)throws Exception{
            options.setIntraOpNumThreads(Math.min(4,Runtime.getRuntime().availableProcessors()));
            options.setInterOpNumThreads(1);options.setMemoryPatternOptimization(false);
            options.setCPUArenaAllocator(false);
            try{session=env.createSession(weights(name).getAbsolutePath(),options);}
            catch(Exception e){options.close();throw e;}
            input=session.getInputNames().iterator().next();
        }
        void run(FloatBuffer buf,int n,int channels,int side,FloatBuffer target,int skip,int length)throws Exception{
            check();buf.rewind();buf.limit(n*channels*side*side);
            try(OnnxTensor t=OnnxTensor.createTensor(env,buf,new long[]{n,channels,side,side});
                OrtSession.Result result=session.run(Collections.singletonMap(input,t))){
                FloatBuffer y=((OnnxTensor)result.get(0)).getFloatBuffer();
                if(y.remaining()<skip+length)throw new IOException("CSL shape");
                y.position(skip);y.limit(skip+length);target.put(y);
            }
        }
        public void close()throws OrtException{try{session.close();}finally{options.close();}}
    }
    // 空间编码只执行一次。复制首尾特征等效于在原始视频两端复制 RGB 帧。
    private FloatBuffer spatial(byte[][] frames,Progress p)throws Exception{
        FloatBuffer code=direct(frames.length*FEAT),input=direct(BATCH*SIZE);
        float[] table=new float[256];for(int i=0;i<256;i++)table[i]=i/127.5f-1;
        float[] rgb=new float[SIZE];
        try(Stage stage=new Stage("spatial")){
            for(int at=0;at<frames.length;at+=BATCH){
                int n=Math.min(BATCH,frames.length-at);input.clear();
                for(int i=at;i<at+n;i++){
                    byte[] f=frames[i];
                    for(int j=0,k=0;j<AREA;j++,k+=3){
                        rgb[j]=table[f[k]&255];rgb[j+AREA]=table[f[k+1]&255];rgb[j+2*AREA]=table[f[k+2]&255];
                    }
                    input.put(rgb);
                }
                stage.run(input,n,3,SIDE,code,0,n*FEAT);
                p.report(10+44*(at+n)/frames.length);
            }
        }
        return code;
    }
    // 两个时序相关模块各需要前后四帧。重叠部分只提供上下文，不重复参与解码。
    private FloatBuffer motion(FloatBuffer code,int count,int padded,Progress p)throws Exception{
        FloatBuffer result=direct(padded*512),window=direct((STEP+2*HALO)*FEAT);
        try(Stage stage=new Stage("motion")){
            for(int i=0;i<padded;i+=STEP){
                int from=Math.max(0,i-HALO),to=Math.min(padded,i+STEP+HALO);
                window.clear();
                for(int j=from;j<to;j++){
                    int start=Math.max(0,Math.min(count-1,j-6))*FEAT;
                    code.clear();code.position(start);code.limit(start+FEAT);window.put(code);
                }
                stage.run(window,to-from,256,14,result,(i-from)*512,Math.min(padded-i,STEP)*512);
                p.report(54+33*Math.min(i+STEP,padded)/padded);
            }
        }
        return result;
    }
    JSONObject analyze(byte[][] frames,Progress p)throws Exception{
        if(enhanced)return slowFast(frames,p);
        int count=frames.length,steps=(count+3)/4,padded=steps*4+12;
        if(count<12||count>150)throw new IOException("frame count");
        FloatBuffer code=spatial(frames,p);
        FloatBuffer fused=motion(code,count,padded,p);
        FloatBuffer logits=direct(steps*2001);
        try(Stage stage=new Stage("language")){
            stage.run(fused,padded,512,1,logits,0,steps*2001);
        }
        p.report(96);
        return sparse(logits,steps);
    }
    // M2ETP 仅保留最后一级识别分支。中间张量由 ORT 持有，避免把特征来回复制到 Java 堆。
    private OrtSession.Result encode(byte[][] frames,Progress p)throws Exception{
        int padded=((frames.length+3)/4)*4+12;
        FloatBuffer input=direct(padded*SIZE);
        float[] rgb=new float[SIZE],table=new float[256];
        for(int i=0;i<256;i++)table[i]=i/127.5f-1;
        for(int i=0;i<padded;i++){
            check();
            byte[] frame=frames[Math.max(0,Math.min(frames.length-1,i-6))];
            for(int j=0,k=0;j<AREA;j++,k+=3){
                rgb[j]=table[frame[k]&255];rgb[j+AREA]=table[frame[k+1]&255];rgb[j+2*AREA]=table[frame[k+2]&255];
            }
            input.put(rgb);
        }
        input.flip();p.report(18);
        try(Stage stage=new Stage("motion");OnnxTensor t=OnnxTensor.createTensor(env,input,new long[]{padded,3,SIDE,SIDE})){
            check();return stage.session.run(Collections.singletonMap("rgb",t));
        }
    }
    private OrtSession.Result extract(byte[][] frames,Progress p)throws Exception{
        try(OrtSession.Result encoded=encode(frames,p)){
            check();p.report(48);
            try(Stage stage=new Stage("features")){
                Map<String,OnnxTensor> inputs=new HashMap<>();
                inputs.put("slow",(OnnxTensor)encoded.get(0));
                inputs.put("fast",(OnnxTensor)encoded.get(1));
                check();return stage.session.run(inputs);
            }
        }
    }
    private JSONObject slowFast(byte[][] frames,Progress p)throws Exception{
        try(OrtSession.Result features=extract(frames,p)){
            check();p.report(81);
            try(Stage stage=new Stage("gloss");
                OrtSession.Result prediction=stage.session.run(Collections.singletonMap("encoded",(OnnxTensor)features.get(0)))){
                check();p.report(96);
                FloatBuffer logits=((OnnxTensor)prediction.get(0)).getFloatBuffer();
                int count=(frames.length+3)/4;
                if(logits.remaining()!=count*2001)throw new IOException("M2ETP shape");
                logits.position(logits.limit());
                return sparse(logits,count);
            }
        }
    }
    private static int[] topWords(float[] scores)throws IOException{
        int[] top=new int[24];
        Arrays.fill(top,-1);
        for(int j=1;j<scores.length;j++){
            float f=scores[j];
            if(!Float.isFinite(f))throw new IOException("invalid model output");
            int k=top.length-1;
            if(top[k]>=0&&scores[top[k]]>=f)continue;
            while(k>0&&(top[k-1]<0||scores[top[k-1]]<f)){top[k]=top[k-1];k--;}
            top[k]=j;
        }
        return top;
    }
    private JSONObject sparse(FloatBuffer scores,int count)throws Exception{
        JSONArray rows=new JSONArray();
        JSONObject dict=new JSONObject();
        float[] values=new float[2001];
        scores.flip();
        for(int i=0;i<count;i++){
            check();
            scores.get(values);
            int[] ids=topWords(values);
            JSONArray row=new JSONArray();
            row.put((double)values[0]);
            for(int j:ids){
                row.put(j);
                row.put((double)values[j]);
                String id=Integer.toString(j);
                if(!dict.has(id))dict.put(id,words.getString(j));
            }
            rows.put(row);
        }
        return new JSONObject().put("rows",rows).put("dict",dict);
    }
}
