// 张轩博 · 导入时仅复制画面轨，原文件保持不变
package cn.shengwujie.mobile;
import android.content.Context;
import android.media.*;
import android.net.Uri;
import java.io.*;
import java.nio.ByteBuffer;

final class VideoImport {
    static File copy(Context context,Uri uri)throws IOException{
        if(!"content".equals(uri.getScheme()))throw new IOException();
        File part=new File(context.getCacheDir(),"import.part"),target=new File(context.getCacheDir(),"room.mp4");
        MediaExtractor ex=new MediaExtractor();
        MediaMuxer mux=null;
        try{
            ex.setDataSource(context,uri,null);
            for(int i=0;i<ex.getTrackCount();i++){
                MediaFormat format=ex.getTrackFormat(i);
                String mime=format.getString(MediaFormat.KEY_MIME);
                if(!"video/avc".equals(mime)&&!"video/hevc".equals(mime))continue;
                long duration=format.getLong(MediaFormat.KEY_DURATION);
                if(duration<4000000||duration>90000000)throw new IOException();
                ex.selectTrack(i);
                mux=new MediaMuxer(part.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                if(format.containsKey(MediaFormat.KEY_ROTATION))mux.setOrientationHint(format.getInteger(MediaFormat.KEY_ROTATION));
                int dest=mux.addTrack(format);mux.start();
                MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                ByteBuffer buffer=ByteBuffer.allocateDirect(8*1024*1024);
                while(!Thread.currentThread().isInterrupted()){
                    buffer.clear();
                    int n=ex.readSampleData(buffer,0);
                    if(n<0)break;
                    if(part.length()>450L*1024*1024)throw new IOException();
                    info.set(0,n,ex.getSampleTime(),(ex.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_SYNC)!=0?MediaCodec.BUFFER_FLAG_KEY_FRAME:0);
                    mux.writeSampleData(dest,buffer,info);
                    if(!ex.advance())break;
                }
                mux.stop();mux.release();mux=null;
                if(Thread.currentThread().isInterrupted()||part.length()<1024||part.length()>450L*1024*1024||!part.renameTo(target))throw new IOException();
                return target;
            }
            throw new IOException();
        }finally{
            ex.release();
            if(mux!=null)try{mux.release();}catch(RuntimeException ignored){}
            part.delete();
        }
    }
}
