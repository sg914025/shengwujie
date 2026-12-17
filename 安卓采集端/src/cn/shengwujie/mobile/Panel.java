// 声无界 · 张轩博
package cn.shengwujie.mobile;
import android.app.Activity;
import android.view.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.widget.*;

abstract class Panel extends Activity {
    static final int BG=0xff0a111c,CARD=0xff141f2c,SURFACE=0xff203041,BRIGHT=0xfff2f7fa,MUTED=0xffadc0d0,MINT=0xff69efd1,GOLD=0xffffc887;
    int dp(float x){return Math.round(x*getResources().getDisplayMetrics().density);}
    GradientDrawable shape(int color,int radius){
        GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));return g;
    }
    LinearLayout group(boolean row){
        LinearLayout l=new LinearLayout(this);l.setOrientation(row?0:1);l.setGravity(Gravity.CENTER_VERTICAL);return l;
    }
    <T extends View> T put(LinearLayout p,T v,int height,int top,float weight){
        LinearLayout.LayoutParams l=new LinearLayout.LayoutParams(weight>0?0:p.getOrientation()==0?-2:-1,height<0?height:dp(height),weight);
        l.topMargin=dp(top);p.addView(v,l);return v;
    }
    TextView txt(String s,int size,int color,boolean bold){
        TextView t=new TextView(this);t.setText(s);t.setTextColor(color);t.setTextSize(size);t.setIncludeFontPadding(false);
        t.setLineSpacing(dp(3),1);if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);return t;
    }
    TextView label(LinearLayout g,String s,int size,int color,int top){return put(g,txt(s,size,color,false),-2,top,0);}
    TextView btn(String text,boolean primary,View.OnClickListener click){
        TextView t=txt(text,15,primary?BG:BRIGHT,true);t.setGravity(Gravity.CENTER);
        t.setBackground(shape(primary?MINT:SURFACE,14));t.setOnClickListener(click);
        t.setPadding(dp(12),0,dp(12),0);t.setFocusable(true);
        t.setAccessibilityDelegate(new View.AccessibilityDelegate(){
            public void onInitializeAccessibilityNodeInfo(View v,android.view.accessibility.AccessibilityNodeInfo info){
                super.onInitializeAccessibilityNodeInfo(v,info);info.setClassName(Button.class.getName());
            }
        });
        return t;
    }
    LinearLayout card(LinearLayout parent,int top){
        LinearLayout l=put(parent,group(false),-2,top,0);l.setPadding(dp(18),dp(16),dp(18),dp(16));l.setBackground(shape(CARD,22));return l;
    }
    void gap(LinearLayout g,int w){g.addView(new Space(this),dp(w),1);}
    void note(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    class Meter extends View{
        Paint brush=new Paint(Paint.ANTI_ALIAS_FLAG);
        final float[] levels=new float[51];
        boolean active;
        Meter(){super(Panel.this);brush.setStrokeCap(Paint.Cap.ROUND);}
        void update(int db,boolean live){
            active=live;
            for(int j=0;j<5;j++){
                System.arraycopy(levels,1,levels,0,50);
                levels[50]=Math.min(1,Math.max(0,(db+78)/65f))*(j==2?1:j==0?.38f:.66f);
            }
            invalidate();
        }
        public void onDraw(Canvas canvas){
            float w=getWidth()/51f,cy=getHeight()/2f;
            brush.setStrokeWidth(w*.52f);
            for(int i=0;i<51;i++){
                float x=(i+.5f)*w,amp=active?levels[i]:(float)(.12+.77*Math.exp(-Math.pow((i-23)/8.0,2))*(.58+.39*Math.cos(i*1.4))+.22*Math.pow(Math.sin(i*.39),4));
                brush.setColor(active?MINT:Color.rgb(50,126+(int)(100*amp),126+(int)(70*amp)));
                float h=Math.max(1,(cy-w)*amp);
                canvas.drawLine(x,cy-h,x,cy+h,brush);
            }
        }
    }
}
