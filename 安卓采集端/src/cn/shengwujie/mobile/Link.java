// 张轩博 · 局域网一次性邀请
package cn.shengwujie.mobile;
import javax.net.ssl.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.*;
import java.util.regex.*;
import org.json.*;

final class Link {
    final String origin, code;
    final boolean scan,account;
    final SSLSocketFactory tls;
    String key;
    static class Expired extends IOException {}
    static final Pattern INVITE=Pattern.compile("https://((?:[0-9]{1,3}\\.){3}[0-9]{1,3}):18764/(scan|account)?#([A-Za-z0-9_-]+)~([a-fA-F0-9]{64})");
    Link(String text) throws Exception {
        Matcher m=INVITE.matcher(text.trim());
        if(!m.matches()) throw new IOException();
        String host=m.group(1);
        for(String s:host.split("\\.")) if(!Integer.toString(Integer.parseInt(s)).equals(s)||Integer.parseInt(s)>255) throw new IOException();
        if(!InetAddress.getByName(host).isSiteLocalAddress()) throw new IOException();
        origin="https://"+host+":18764";
        scan="scan".equals(m.group(2));account="account".equals(m.group(2));
        code=m.group(3);
        if(code.length()!=(scan?40:32)) throw new IOException();
        byte[] pin=new byte[32];
        for(int i=0;i<32;i++) pin[i]=(byte)Integer.parseInt(m.group(4).substring(2*i,2*i+2),16);
        SSLContext context=SSLContext.getInstance("TLS");
        context.init(null,new TrustManager[]{new X509TrustManager(){
            public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
            public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException();}
            public void checkServerTrusted(X509Certificate[] c,String a)throws CertificateException{
                try{
                    c[0].checkValidity();
                    if(!MessageDigest.isEqual(pin,MessageDigest.getInstance("SHA-256").digest(c[0].getEncoded())))throw new CertificateException("pin");
                }catch(Exception e){throw new CertificateException(e);}
            }
        }},null);
        tls=context.getSocketFactory();
    }
    JSONObject post(String path,JSONObject data)throws Exception{
        byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
        return send(path,new ByteArrayInputStream(bytes),bytes.length,null);
    }
    interface Progress {void set(int percent);}
    JSONObject send(String path,InputStream in,long length,Progress progress)throws Exception{
        return send(path,in,length,progress,null);
    }
    JSONObject send(String path,InputStream in,long length,Progress progress,String ticket)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(origin+path).openConnection(Proxy.NO_PROXY);
        try{
            c.setSSLSocketFactory(tls);
            c.setConnectTimeout(4500);
            c.setReadTimeout(progress==null?5000:30000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setRequestProperty("Origin",origin);
            c.setRequestProperty("X-Home","1");
            c.setRequestProperty("Content-Type",progress==null?"application/json":"application/octet-stream");
            if(progress!=null)c.setRequestProperty("X-Scan",code);
            if(ticket!=null){
                c.setRequestProperty("X-Device",key);c.setRequestProperty("X-Caption",ticket);
                c.setRequestProperty("Content-Type","application/octet-stream");c.setReadTimeout(15000);
            }
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(length);
            try(OutputStream out=c.getOutputStream()){
                byte[] buffer=new byte[65536];
                int n,last=-1;
                long done=0;
                while((n=in.read(buffer))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                    out.write(buffer,0,n);done+=n;
                    int pct=(int)(done*100/length);
                    if(progress!=null&&last!=pct)progress.set(last=pct);
                }
            }
            int status=c.getResponseCode();
            if(status==403)throw new Expired();
            if(status!=200)throw new IOException("HTTP "+status);
            try(BufferedReader br=new BufferedReader(new InputStreamReader(c.getInputStream(),StandardCharsets.UTF_8))){
                String line=br.readLine();
                return new JSONObject(line);
            }
        }finally{c.disconnect();}
    }
}
