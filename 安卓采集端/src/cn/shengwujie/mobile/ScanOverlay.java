// 声无界 · 张轩博。只在屏幕上绘制辅助线，不写进原始录像。
package cn.shengwujie.mobile;
import android.content.Context;
import android.graphics.*;
import android.view.View;

final class ScanOverlay extends View {
    static final int CYAN=0xff5deaff, ORANGE=0xffffae45;
    final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);
    final float density;
    final boolean room;
    float sweep;
    ScanOverlay(Context c,boolean diagram){
        super(c);density=c.getResources().getDisplayMetrics().density;room=diagram;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }
    void stroke(int color,float weight){
        pen.setStyle(Paint.Style.STROKE);pen.setColor(color);pen.setStrokeWidth(weight);pen.setStrokeCap(Paint.Cap.ROUND);
    }
    void glow(Canvas c,float x,float y,int color,float radius){
        pen.setShader(new RadialGradient(x,y,radius,new int[]{color,0x72ffffff&color,color&0xffffff},new float[]{0,.29f,1},Shader.TileMode.CLAMP));
        pen.setStyle(Paint.Style.FILL);pen.setAlpha(255);c.drawCircle(x,y,radius,pen);
        pen.setShader(null);pen.setColor(0xfffcffff);c.drawCircle(x,y,radius*.16f,pen);
    }
    void model(Canvas c){
        float ratio=Math.min(getWidth()/320f,getHeight()/124f);c.translate(getWidth()*.5f,getHeight()*.5f);c.scale(ratio,ratio);
        stroke(0x4125caff,.6f);
        for(int i=-12;i<=12;i++){
            c.drawLine(-192,i*9-68,192,i*9+100,pen);
            c.drawLine(192,i*9-68,-192,i*9+100,pen);
        }
        for(int k:new int[]{-1,1}){
            Path p=new Path();p.moveTo(0,-56);p.lineTo(k*99,-16);p.lineTo(k*99,17);p.lineTo(0,-23);p.close();
            pen.setStyle(Paint.Style.FILL);pen.setColor(k==1?0xff083e60:0xff0a5378);c.drawPath(p,pen);
            stroke(CYAN,1.35f);c.drawPath(p,pen);c.drawLine(k*99,17,0,57,pen);
            stroke(0x9b3bd6ff,.7f);
            for(int j=1;j<12;j++)c.drawLine(k*j*8.25f,-56+j*40f/12,k*j*8.25f,-23+j*40f/12,pen);
            for(int j=1;j<4;j++)c.drawLine(0,-56+j*8.25f,k*99,-16+j*8.25f,pen);
            stroke(0xff8df6ff,1.3f);
            c.drawLine(k*17,-40,k*64,-21,pen);c.drawLine(k*17,-40,k*17,-23,pen);
            c.drawLine(k*64,-21,k*64,-4,pen);c.drawLine(k*17,-23,k*64,-4,pen);
            glow(c,k*99,-16,CYAN,11);
        }
        stroke(ORANGE,1.85f);c.drawArc(-51,-8,51,36,54,323,false,pen);
        glow(c,49,20,ORANGE,14);glow(c,-51,14,ORANGE,14);
        pen.setStyle(Paint.Style.FILL);pen.setColor(0xff082237);c.drawRoundRect(-8,-14,8,15,3,3,pen);
        stroke(CYAN,1.8f);c.drawRoundRect(-8,-14,8,15,3,3,pen);c.drawLine(-2,11,2,11,pen);
        glow(c,0,-56,CYAN,10);
    }
    protected void onDraw(Canvas c){
        if(room){model(c);return;}
        float w=getWidth()/density,h=getHeight()/density;
        c.scale(density,density);
        float l=22,t=h*.18f,b=h*.625f,cx=w/2,cy=(t+b)/2;
        pen.setStyle(Paint.Style.FILL);pen.setColor(0x10001a32);c.drawRect(0,0,w,h,pen);
        stroke(0x60a6edf8,.8f);
        for(int j=1;j<=2;j++){
            float x=l+(w-2*l)*j/3,y=t+(b-t)*j/3;
            c.drawLine(x,t,x,b,pen);c.drawLine(l,y,w-l,y,pen);
        }
        for(int k:new int[]{1,-1})for(int m:new int[]{1,-1}){
            float x=k==1?l:w-l,y=m==1?t:b;
            stroke(0x70021c35,4);c.drawLine(x,y,x+24*k,y,pen);c.drawLine(x,y,x,y+m*24,pen);
            stroke(CYAN,2);c.drawLine(x,y,x+24*k,y,pen);c.drawLine(x,y,x,y+m*24,pen);
            glow(c,x,y,CYAN,8);
        }
        stroke(0x99022339,2.4f);c.drawCircle(cx,cy,10,pen);
        stroke(0xffbeffff,1.4f);c.drawCircle(cx,cy,10,pen);c.drawLine(cx-17,cy,cx-6,cy,pen);c.drawLine(cx+6,cy,cx+17,cy,pen);
        float y=b+26;
        pen.setStyle(Paint.Style.FILL);pen.setColor(0xdf011b31);c.drawRoundRect(22,y-13,w-22,y+13,8,8,pen);
        for(int j=0;j<=36;j++){
            float x=35+(w-70)*j/36,f=j%9==0?7:3;
            stroke(j*10<=sweep?ORANGE:0xff5a9aba,1.5f);c.drawLine(x,y-f,x,y+f,pen);
        }
        glow(c,35+(w-70)*sweep/360,y,ORANGE,12);
    }
}
