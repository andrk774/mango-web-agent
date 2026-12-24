package app.mango.bridge;


import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.regex.*;
import javax.net.ssl.*;
import org.json.JSONObject;

/** A single attended projection. Everything except the peer identity stays in process memory. */
public final class LocalLink extends Thread {
    private static final Pattern INVITE = Pattern.compile(
        "mangobridge://lan/([0-9.]{7,15})/([0-9]{4,5})/([0-9a-f]{64})/([a-zA-Z0-9_-]{43})");
    public static boolean accepts(String raw) {
        if(raw==null) return false;
        Matcher m=INVITE.matcher(raw);
        if(!m.matches()||Integer.parseInt(m.group(2))<1024||Integer.parseInt(m.group(2))>65535)return false;
        String[] parts=m.group(1).split("\\.",-1);
        if(parts.length!=4)return false;
        for(String v:parts) if(!v.matches("0|[1-9][0-9]{0,2}")||Integer.parseInt(v)>255)return false;
        int n=Integer.parseInt(parts[1]);
        return parts[0].equals("10")||(parts[0].equals("172")&&n>=16&&n<=31)||
               (parts[0].equals("192")&&n==168);
    }
    public static String peer(String raw) {
        Matcher m=INVITE.matcher(raw);
        if(!m.matches())return "";
        return m.group(1)+"   ·   "+m.group(3).substring(0,8).toUpperCase(java.util.Locale.ROOT);
    }
    static String fingerprint(X509Certificate cert) throws GeneralSecurityException {
        StringBuilder hex=new StringBuilder();
        for(byte b:MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()))
            hex.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return hex.toString();
    }
    private final Projection session;
    private final URL url;
    private final String pin, invite;
    private final SSLSocketFactory tls;
    private final ArrayBlockingQueue<JSONObject> help=new ArrayBlockingQueue<>(5);
    private volatile boolean done;
    volatile JSONObject support;
    volatile String markId, markedImage;
    LocalLink(Projection s,String raw) throws Exception {
        if(!accepts(raw))throw new IllegalArgumentException();
        Matcher m=INVITE.matcher(raw);m.matches();
        session=s;
        url=new URL("https://"+m.group(1)+":"+m.group(2)+"/v1/bridge");
        pin=m.group(3);invite=m.group(4);
        X509TrustManager pinned=new X509TrustManager(){
            public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
            public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException();}
            public void checkServerTrusted(X509Certificate[] chain,String algorithm)throws CertificateException {
                if(chain==null||chain.length!=1)throw new CertificateException();
                try{
                    if(!pin.equals(fingerprint(chain[0])))throw new CertificateException();
                    chain[0].checkValidity();
                }catch(GeneralSecurityException ex){throw new CertificateException(ex);}
            }
        };
        SSLContext context=SSLContext.getInstance("TLS");
        context.init(null,new TrustManager[]{pinned},null);
        tls=context.getSocketFactory();
    }
    void shutdown(){done=true;interrupt();}
    void message(String task,String text) {
        try {help.offer(new JSONObject().put("task",task).put("approved",true).put("text",text));}
        catch(Exception ignored){}
    }
    JSONObject send(String token,String op,JSONObject data) throws Exception {
        byte[] b=data.put("token",token).put("op",op).toString().replace("\\/","/").getBytes(StandardCharsets.UTF_8);
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection(Proxy.NO_PROXY);
        c.setSSLSocketFactory(tls);
        // Android verifies the IP against the certificate SAN in addition to the pin.
        c.setConnectTimeout(3500);c.setReadTimeout(session==null?15000:4000);c.setInstanceFollowRedirects(false);
        c.setRequestMethod("POST");c.setUseCaches(false);c.setDoOutput(true);
        c.setRequestProperty("Content-Type","application/json");
        c.setFixedLengthStreamingMode(b.length);
        boolean read=false;
        try {
            try(OutputStream os=c.getOutputStream()){os.write(b);}
            if(c.getResponseCode()!=200)throw new IOException();
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try(InputStream stream=c.getInputStream()){
                byte[] buf=new byte[8192];
                for(int n;(n=stream.read(buf))!=-1;){
                    if(bytes.size()+n>210000)throw new IOException();
                    bytes.write(buf,0,n);
                }
            }
            read=true;
            return new JSONObject(bytes.toString("UTF-8"));
        }finally{if(!read)c.disconnect();}
    }
    public static boolean hub(String value){
        return value!=null && value.startsWith("mangobridge://hub/") && accepts(value.replace("://hub/","://lan/"));
    }
    JSONObject join(JSONObject d) throws Exception {return send(invite,"join",d);}
    volatile int frameDelay=50;
    @Override public void run(){
        String token=null;
        try {
            JSONObject next=new JSONObject(session.exchange("{}"));
            if(done||!next.optBoolean("ready"))return;
            JSONObject joined=send(invite,"join",new JSONObject().put("code",next.getString("code")));
            token=joined.getString("token");
            JSONObject state=new JSONObject();
            String previous=null;
            while(!done){
                long before=android.os.SystemClock.elapsedRealtime();
                boolean live="live".equals(state.optString("state"));
                if(live){
                    JSONObject h=help.poll();
                    if(h!=null)send(token,"help",h);
                }
                next=new JSONObject(session.exchange(state.put("live",live).toString()));
                if(done||!next.optBoolean("ready"))break;
                next.put("source","screen");
                if(support!=null){
                    next.put("epoch",support.optInt("epoch"));
                    if(support.optBoolean("paused"))next.remove("frame");
                }
                String current=next.optString("frame","");
                // No second copy of an unchanged frame on the wire.
                if(live && !current.isEmpty() && current.equals(previous) && state.optInt("version")>0) {
                    next.remove("frame");next.put("same",state.optInt("version"));
                }
                state=send(token,"poll",next);
                previous=current;
                if("closed".equals(state.optString("state")))break;
                support=state.optJSONObject("support");
                JSONObject mark=support==null?null:support.optJSONObject("mark");
                if(mark==null){markId=null;markedImage=null;}
                else if(!mark.optString("id").equals(markId)){
                    String id=mark.getString("id");
                    try{
                        markedImage=send(token,"help",new JSONObject().put("task","image").put("id",id)).getString("frame");
                        markId=id;
                    } catch(IOException ignored){markedImage=null;}
                }
                long elapsed=android.os.SystemClock.elapsedRealtime()-before;
                if(live){
                    if(elapsed>95)frameDelay=Math.min(220,frameDelay+14);
                    else if(elapsed<58)frameDelay=Math.max(42,frameDelay-3);
                }
                Thread.sleep(live?Math.max(1,(support!=null&&support.optBoolean("paused")?300:frameDelay)-elapsed):500);
            }
        }catch(Exception ignored){
            if(!done)session.end("Связь с ПК прервана. Проверьте сеть и создайте новый QR.");
        }finally{
            support=null;markedImage=null;help.clear();
            if(!done&&Projection.running)session.end(null);
            if(token!=null)try{send(token,"stop",new JSONObject());}catch(Exception ignored){}
        }
    }
}
