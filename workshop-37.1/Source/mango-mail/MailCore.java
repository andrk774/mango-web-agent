package app.mango.bridge;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.regex.*;
import javax.net.ssl.*;
import org.json.*;

/** One paired session in memory, one versioned local mailbox on disk. */
final class MailCore {
    private final Path store;
    private final String identity;
    private URL url;
    private SSLSocketFactory tls;
    private String device,token;
    private volatile HttpsURLConnection active;
    volatile boolean visible;
    static final Pattern QR=Pattern.compile("mangobridge://hub/([0-9.]{7,15})/([0-9]{4,5})/([0-9a-f]{64})/([A-Za-z0-9_-]{43})");
    MailCore(File file,String id){store=file.toPath();identity=id;}
    void close(){visible=false;HttpsURLConnection c=active;if(c!=null)c.disconnect();}
    static void validate(Matcher m)throws IOException{
        int port=Integer.parseInt(m.group(2));
        String[] a=m.group(1).split("\\.",-1);
        if(a.length!=4||port<1024||port>65535)throw new IOException();
        for(String s:a)if(!s.matches("0|[1-9][0-9]{0,2}")||Integer.parseInt(s)>255)throw new IOException();
        int b=Integer.parseInt(a[1]);
        if(!(a[0].equals("10")||a[0].equals("172")&&b>=16&&b<=31||a[0].equals("192")&&b==168))throw new IOException();
    }
    private JSONObject database(JSONObject d,boolean write)throws Exception{
        synchronized(MailCore.class){
            Path legacy=store.resolveSibling("mail.json.bak");
            if(!Files.exists(store)&&Files.isRegularFile(legacy))
                Files.move(legacy,store,StandardCopyOption.ATOMIC_MOVE);
            JSONObject previous;
            try{previous=new JSONObject(new String(Files.readAllBytes(store),StandardCharsets.UTF_8));}
            catch(NoSuchFileException empty){previous=new JSONObject().put("version",0);}
            if(!write)return previous;
            if(previous.getInt("version")!=d.getInt("version"))
                return new JSONObject().put("error","Почта обновилась. Откройте приложение заново.");
            int version=d.getInt("version")+1;
            byte[] raw=new JSONObject().put("version",version).put("data",d.getJSONObject("data")).toString().getBytes(StandardCharsets.UTF_8);
            if(raw.length>10*1024*1024)return new JSONObject().put("error","Почта заполнена. Удалите ненужные черновики или доставленные письма.");
            Path tmp=store.resolveSibling("mail.json.pending");
            try(FileOutputStream stream=new FileOutputStream(tmp.toFile())){
                stream.write(raw);stream.getFD().sync();
            }
            Files.move(tmp,store,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            return new JSONObject().put("version",version);
        }
    }
    private JSONObject send(String key,JSONObject d)throws Exception{
        if(!visible)throw new IOException();
        HttpsURLConnection con=active=WorkshopWire.open(url,tls);
        try{return new JSONObject(new String(WorkshopWire.post(con,key,d.toString().getBytes(StandardCharsets.UTF_8)),StandardCharsets.UTF_8));}
        finally{con.disconnect();active=null;}
    }
    JSONObject joinValidated(Matcher m)throws Exception{
        token=null;url=new URL("https://"+m.group(1)+":"+m.group(2));tls=WorkshopWire.factory(m.group(3));
        JSONObject v=send(m.group(4),new JSONObject().put("op","deckJoin").put("client","post11"));
        if(v.has("error"))return v;
        device=v.getString("device");token=v.getString("token");
        return new JSONObject().put("label",v.getString("label"));
    }
    JSONObject perform(JSONObject d)throws Exception{
        String op=d.getString("op");
        if(op.equals("load")||op.equals("save")){
            try{return database(d,op.equals("save"));}
            catch(Exception invalid){return new JSONObject().put("error","Не удалось прочитать или записать почту. Проверьте свободное место.");}
        }
        if(op.equals("join")){
            Matcher m=QR.matcher(d.getString("qr"));if(!m.matches())throw new IOException();
            validate(m);return joinValidated(m);
        }
        if(token==null)throw new IOException();
        JSONObject msg=new JSONObject().put("device",device).put("op","deck");
        if(op.equals("leave")){
            try{return send(token,msg.put("action","leave"));}finally{token=null;}
        }
        if(op.equals("status"))return send(token,msg.put("action","status"));
        if(!op.equals("exchange"))throw new IOException();
        msg.put("cap","mail").put("action","mail").put("identity",identity).put("generation",d.getInt("generation"));
        if(d.optBoolean("probe"))msg.put("probe",true);
        else msg.put("node",d.getString("node")).put("send",d.getJSONArray("send")).put("ack",d.getJSONArray("ack"));
        return send(token,msg);
    }
}
