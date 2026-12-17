// 张轩博 · 位置失效判断，气压仅展示相对变化
package cn.shengwujie.mobile;
import android.content.Context;
import android.hardware.*;
import android.os.SystemClock;
import java.util.Locale;

final class Motion implements SensorEventListener {
    final SensorManager manager;
    final Sensor acc,gyro,pressure;
    final Runnable moved;
    private float x,y,z,p0,p;
    private boolean initialized;
    private long previous,stillAt;
    private float energy,rotation;
    Motion(Context c,Runnable action){
        moved=action;
        manager=(SensorManager)c.getSystemService(Context.SENSOR_SERVICE);
        acc=manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        gyro=manager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        pressure=manager.getDefaultSensor(Sensor.TYPE_PRESSURE);
    }
    void start(){
        initialized=false;
        for(Sensor s:new Sensor[]{acc,gyro,pressure})if(s!=null)manager.registerListener(this,s,SensorManager.SENSOR_DELAY_GAME);
    }
    void stop(){manager.unregisterListener(this);}
    void reset(){energy=rotation=0;previous=0;p0=p;}
    boolean steady(){return SystemClock.elapsedRealtime()-stillAt>1700;}
    String status(){
        String base=(acc==null?"无加速度计":"加速度计可用")+"   ·   "+(gyro==null?"无陀螺仪":"陀螺仪可用");
        if(pressure==null)return base+"\n未检测到气压计";
        if(p0<=0||p<=0)return base+"\n正在读取气压";
        return base+String.format(Locale.CHINA,"\n气压 %.1f hPa   ·   相对高度约 %+.1f m",p,SensorManager.getAltitude(p0,p));
    }
    public void onAccuracyChanged(Sensor sensor,int accuracy){}
    public void onSensorChanged(SensorEvent event){
        float[] v=event.values;
        if(event.sensor==pressure){
            if(v[0]<300||v[0]>1100)return;
            p=p==0?v[0]:p*.92f+v[0]*.08f;if(p0==0)p0=p;
            return;
        }
        long now=SystemClock.elapsedRealtime();
        if(event.sensor==gyro){
            float speed=(float)Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]);
            float dt=previous==0?0:Math.min(.1f,(event.timestamp-previous)*1e-9f);
            previous=event.timestamp;
            rotation=Math.max(0,rotation+(speed-.12f)*dt);
            if(speed>.35f)stillAt=now;
            if(rotation>.27f){rotation=0;moved.run();}
        } else {
            if(!initialized){initialized=true;x=v[0];y=v[1];z=v[2];return;}
            float a=v[0]-x,b=v[1]-y,c=v[2]-z;
            x+=.08f*a;y+=.08f*b;z+=.08f*c;
            float delta=(float)Math.sqrt(a*a+b*b+c*c);
            energy=Math.max(0,energy*.88f+Math.min(4,delta)-.42f);
            if(delta>1.15f)stillAt=now;
            if(energy>5){energy=0;moved.run();}
        }
    }
}
