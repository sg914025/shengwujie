// 声无界 · 张轩博 · 仅在当前进程内持有手机会话
package cn.shengwujie.mobile;
import android.widget.*;
import org.json.*;
import java.util.*;
import java.text.SimpleDateFormat;
import android.os.SystemClock;

final class AccountSync {
    final MainActivity a;
    Link link;
    boolean busy,enabled;
    long due;
    TextView title,summary,diary,starText,join,paste,change;
    String name="";
    final ArrayList<JSONObject> queue=new ArrayList<>();
    final HashSet<String> stars=new HashSet<>();
    Boolean desired;
    AccountSync(MainActivity panel){a=panel;}
    void render(LinearLayout page){
        LinearLayout c=a.card(page,12);
        title=a.label(c,"本地账号",19,Panel.BRIGHT,0);
        summary=a.label(c,"在电脑「我的」中注册或登录，生成一次性登录码。手机与电脑连接同一 WiFi。",13,Panel.MUTED,8);
        LinearLayout row=a.put(c,a.group(true),-2,13,0);
        join=a.put(row,a.btn("扫码登录",true,v->{if(link==null)a.camera(0);else logout();}),46,0,1);
        a.gap(row,8);
        paste=a.put(row,a.btn("粘贴登录链接",false,v->{if(link==null)a.paste();else{due=0;tick();}}),46,0,1);
        starText=a.label(c,"",13,Panel.MINT,8);
        change=a.put(c,a.btn("",false,v->{if(link!=null&&!busy){desired=!enabled;due=0;tick();}}),44,6,0);
        diary=a.label(c,"",13,Panel.MUTED,8);
        view();
    }
    void view(){
        boolean ok=link!=null;
        title.setText(ok?name:"本地账号");
        join.setText(ok?"退出登录":"扫码登录");
        paste.setText(ok?"立即同步":"粘贴登录链接");
        change.setText(enabled?"停止声音日记":"开启声音日记");
        change.setVisibility(ok?0:8);diary.setVisibility(ok?0:8);starText.setVisibility(ok?0:8);
        join.setEnabled(!busy);paste.setEnabled(!busy);change.setEnabled(!busy);
        if(a.connection!=null)a.refresh();
    }
    void login(Link l){
        a.page(3);
        if(link!=null||busy){a.note("请先退出当前账号。");return;}
        busy=true;view();summary.setText("正在验证电脑登录码…");
        a.network.execute(()->{
            try{
                JSONObject data=l.post("/account",new JSONObject().put("cmd","claim").put("token",l.code));
                l.key=data.getString("token");
                a.ui.post(()->{if(!a.isDestroyed()){link=l;busy=false;apply(data);}});
            }catch(Exception e){a.ui.post(()->{busy=false;view();summary.setText(e instanceof Link.Expired?"登录码已失效，请在电脑上重新生成。":"登录失败，请检查 WiFi、服务地址与有效期。");});}
        });
    }
    void apply(JSONObject data){
        due=SystemClock.elapsedRealtime()+5000;
        name=data.optString("name");
        enabled=data.optBoolean("saveDiary");
        stars.clear();
        JSONArray list=data.optJSONArray("favorites");
        if(list!=null)for(int i=0;i<list.length();i++)stars.add(list.optString(i));
        starText.setText(stars.isEmpty()?"重点声音可在电脑「实时感知」中添加":"重点声音  "+android.text.TextUtils.join("、",stars));
        SimpleDateFormat fmt=new SimpleDateFormat("HH:mm:ss",Locale.CHINA);
        summary.setText("已同步  "+fmt.format(new Date())+"  ·  "+link.origin.substring(8)+"\n日记仅同步声音事件，不上传录音。关闭应用后需重新扫码。");
        JSONArray rows=data.optJSONArray("entries");
        StringBuilder lines=new StringBuilder("最近的声音");
        if(rows==null||rows.length()==0)lines.append("  ·  暂无记录");
        else for(int i=rows.length()-1;i>=Math.max(0,rows.length()-5);i--){
            JSONObject r=rows.optJSONObject(i);
            lines.append("\n").append(fmt.format(new Date(r.optLong("time")))).append("   ").append(r.optString("label")).append("  ·  ").append(r.optString("source"));
        }
        diary.setText(lines.toString());view();
    }
    void record(Listener.Sound sound){
        if(link==null||!enabled||Boolean.FALSE.equals(desired))return;
        long stamp=System.currentTimeMillis();
        try{
            JSONObject prev=queue.isEmpty()?null:queue.get(queue.size()-1);
            if(prev!=null&&sound.label.equals(prev.optString("label"))&&stamp-prev.getLong("time")<prev.optDouble("duration")*1000+550&&!busy){
                prev.put("duration",(stamp-prev.getLong("time"))/1000.0+.975);return;
            }
            if(queue.size()<128)queue.add(new JSONObject().put("time",stamp).put("id",UUID.randomUUID().toString()).put("label",sound.label).put("duration",.975).put("level",sound.db));
        }catch(JSONException ignored){}
    }
    void tick(){
        if(link==null||busy||!a.visible||SystemClock.elapsedRealtime()<due)return;
        Link l=link;busy=true;view();
        final ArrayList<JSONObject> batch=new ArrayList<>(queue);
        final Boolean setting=desired;
        a.network.execute(()->{
            try{
                JSONObject payload=new JSONObject().put("cmd","sync").put("token",l.key).put("events",new JSONArray(batch));
                if(setting!=null)payload.put("saveDiary",setting);
                JSONObject data=l.post("/account",payload);
                a.ui.post(()->{if(link==l&&!a.isDestroyed()){busy=false;queue.removeAll(batch);desired=null;apply(data);}});
            }catch(Exception e){a.ui.post(()->{
                if(link!=l||a.isDestroyed())return;
                busy=false;due=SystemClock.elapsedRealtime()+7000;
                if(e instanceof Link.Expired){reset();summary.setText("电脑已退出或授权失效，请重新扫码。");}
                else{summary.setText("同步暂时中断，稍后重试。可退出后重新扫码。");view();}
            });}
        });
    }
    void reset(){
        link=null;busy=false;enabled=false;queue.clear();stars.clear();desired=null;name="";
        diary.setText("");starText.setText("");summary.setText("已退出，请在电脑「我的」生成新的登录码。");view();
    }
    void logout(){
        final Link old=link;
        reset();
        if(old!=null)a.network.execute(()->{try{old.post("/account",new JSONObject().put("cmd","logout").put("token",old.key));}catch(Exception ignored){}});
    }
}
