// 张轩博 · 16 kHz 单通道，仅在本机推理
package cn.shengwujie.mobile;
import android.content.Context;
import android.media.*;
import java.io.*;
import java.nio.*;
import java.util.*;
import org.tensorflow.lite.Interpreter;

final class Listener implements AutoCloseable {
    private final Interpreter model;
    private final List<String> names=new ArrayList<>();
    private final int count;
    private final ByteBuffer input,output;
    private double floor=-65;
    static class Sound {
        String label;
        int db,snr;
        float score;
        Sound(String s,int d,int r,float v){label=s;db=d;snr=r;score=v;}
    }
    Listener(Context context)throws IOException{
        try(BufferedReader br=new BufferedReader(new InputStreamReader(context.getAssets().open("labels.txt"),"UTF-8"))){
            String s;while((s=br.readLine())!=null)names.add(s);
        }
        ByteBuffer data;
        try(InputStream stream=context.getAssets().open("yamnet.tflite")){
            data=ByteBuffer.allocateDirect(stream.available()).order(ByteOrder.nativeOrder());
            byte[] buffer=new byte[65536];int n;
            while((n=stream.read(buffer))!=-1)data.put(buffer,0,n);
            data.rewind();
        }
        model=new Interpreter(data,new Interpreter.Options().setNumThreads(2));
        count=model.getInputTensor(0).numElements();
        if(model.getOutputTensor(0).numElements()!=521||count!=15600)throw new IOException("model dimensions");
        input=ByteBuffer.allocateDirect(count*4).order(ByteOrder.nativeOrder());
        output=ByteBuffer.allocateDirect(521*4).order(ByteOrder.nativeOrder());
    }
    Sound classify(short[] pcm){
        double sum=0;
        input.rewind();output.rewind();
        for(short x:pcm){float v=x/32768f;input.putFloat(v);sum+=v*v;}
        int db=(int)Math.max(-96,10*Math.log10(sum/count+1e-10));
        input.rewind();
        model.run(input,output);
        int index=0;float score=0;
        for(int i=0;i<521;i++){
            if(i>=500&&i<=504||i==520)continue;
            float value=output.getFloat(i*4);
            if(value>score){score=value;index=i;}
        }
        int snr=(int)Math.max(0,db-floor);
        floor=Math.max(-85,floor+(db-floor)*(db<floor?.25:.035));
        if(db< -72||names.get(index).equals("Silence")||names.get(index).equals("安静"))return new Sound("安静",db,snr,0);
        return new Sound(score>=.22?names.get(index):"声音不明确",db,snr,score);
    }
    Sound test(){
        short[] pcm=new short[count];
        for(int i=0;i<count;i++)pcm[i]=(short)(Math.sin(2*Math.PI*880*i/16000)*8000*(i%6400<3500?1:0));
        return classify(pcm);
    }
    interface Callback{void render(Sound s,short[] window);}
    void listen(Callback callback)throws IOException{
        int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if(min<0)throw new IOException("audio");
        AudioRecord mic=new AudioRecord(MediaRecorder.AudioSource.MIC,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(min*2,64000));
        try{
            mic.startRecording();
            if(mic.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING)throw new IOException("busy");
            short[] pcm=new short[count];
            int offset=0;
            while(!Thread.currentThread().isInterrupted()){
                int n=mic.read(pcm,offset,Math.min(1600,count-offset));
                if(n<=0)throw new IOException("read");
                offset+=n;
                if(offset==count){
                    callback.render(classify(pcm),pcm.clone());
                    System.arraycopy(pcm,count/2,pcm,0,count/2);
                    offset=count/2;
                }
            }
        }finally{mic.release();}
    }
    public void close(){model.close();}
}
