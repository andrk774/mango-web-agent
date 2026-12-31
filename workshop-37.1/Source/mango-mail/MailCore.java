package app.mango.bridge;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.regex.*;
import java.util.HashSet;
import java.util.Set;
import javax.net.ssl.*;
import org.json.*;

/** One paired session in memory, one versioned local mailbox on disk. */
final class MailCore {
    private final Path store;
    private final String identity;
    private URL url;
    private SSLSocketFactory tls;
    private String device,token,peer;
    private volatile Set<String> profiles = new HashSet<>();
    private volatile String selection = "local";
    private volatile long epoch;
    private static final Pattern ID = Pattern.compile("[0-9a-f]{32}");

    // Only mailbox projects known after load or a committed save can use profile-scoped services.
    private static Set<String> profileIds(JSONObject data) throws Exception {
        Set<String> ids = new HashSet<>();
        if(data == null)return ids;
        data.getJSONArray("rows");
        data.getJSONArray("acks");
        JSONArray nodes=data.getJSONArray("nodes");
        for(int i=0;i<nodes.length();i++){
            Object id=nodes.getJSONObject(i).get("id");
            if(!(id instanceof String key) || !ID.matcher(key).matches() || !ids.add(key))throw new IOException();
        }
        return ids;
    }
    private boolean known(String id){return "local".equals(id) || profiles.contains(id);}
    synchronized boolean select(String id){
        String next = known(id) ? id : null;
        if(!java.util.Objects.equals(next,selection))epoch++;
        selection = next;
        return selection != null;
    }
    long profileEpoch(){return epoch;}
    boolean active(String id){return id!=null && id.equals(selection) && known(id);}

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
    static boolean validPair(String qr){
        if(qr==null || qr.length()>160)return false;
        Matcher m=QR.matcher(qr);
        if(!m.matches())return false;
        try{validate(m);return true;}catch(IOException invalid){return false;}
    }
    private JSONObject database(JSONObject d,boolean write)throws Exception{
        synchronized(MailCore.class){
            Path legacy=store.resolveSibling("mail.json.bak");
            if(!Files.exists(store)&&Files.isRegularFile(legacy))
                Files.move(legacy,store,StandardCopyOption.ATOMIC_MOVE);
            JSONObject previous;
            try{
                if(Files.size(store)>10*1024*1024)throw new IOException();
                previous=new JSONObject(StandardCharsets.UTF_8.newDecoder().decode(
                    java.nio.ByteBuffer.wrap(Files.readAllBytes(store))).toString());
            }
            catch(NoSuchFileException empty){previous=new JSONObject().put("version",0);}
            if(!write){
                profiles=profileIds(previous.has("data")?previous.getJSONObject("data"):null);
                return previous;
            }
            if(previous.getInt("version")!=d.getInt("version"))
                return new JSONObject().put("error","Почта обновилась. Откройте приложение заново.");
            Set<String> next = profileIds(d.getJSONObject("data"));
            if(!next.containsAll(profiles))throw new IOException();
            int version=Math.addExact(d.getInt("version"),1);
            byte[] raw=new JSONObject().put("version",version).put("data",d.getJSONObject("data")).toString().getBytes(StandardCharsets.UTF_8);
            if(raw.length>10*1024*1024)return new JSONObject().put("error","Почта заполнена. Удалите ненужные черновики или доставленные письма.");
            Path tmp=store.resolveSibling("mail.json.pending");
            try(FileOutputStream stream=new FileOutputStream(tmp.toFile())){
                stream.write(raw);stream.getFD().sync();
            }
            Files.move(tmp,store,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            profiles=next;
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
        token=null;peer=null;url=new URL("https://"+m.group(1)+":"+m.group(2));tls=WorkshopWire.factory(m.group(3));
        JSONObject v=send(m.group(4),new JSONObject().put("op","deckJoin").put("client","post11"));
        if(v.has("error"))return v;
        String id=v.getString("device"),key=v.getString("token"),label=v.getString("label");
        if(!ID.matcher(id).matches()||!key.matches("[a-zA-Z0-9_-]{43}")||label.isEmpty()||label.length()>256)
            throw new IOException();
        device=id;token=key;
        return new JSONObject().put("label",label);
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
            try{return send(token,msg.put("action","leave"));}finally{token=null;peer=null;}
        }
        if(op.equals("status"))return send(token,msg.put("action","status"));
        if(!op.equals("exchange"))throw new IOException();
        msg.put("cap","mail").put("action","mail").put("identity",identity).put("generation",d.getInt("generation"));
        if(Boolean.TRUE.equals(d.opt("probe"))){
            peer=null;
            JSONObject result=send(token,msg.put("probe",true));
            if(!result.has("error")){
                Object id=result.get("node");
                if(!(id instanceof String node) || !ID.matcher(node).matches())throw new IOException();
                peer=node;
            }
            return result;
        }
        if(peer==null||!peer.equals(d.get("node"))||!profiles.contains(peer))throw new IOException();
        JSONArray out=d.getJSONArray("send"),acks=d.getJSONArray("ack"),batch=new JSONArray();
        if(out.length()>12||acks.length()>100)throw new IOException();
        for(int i=0;i<acks.length();i++)
            if(!ID.matcher(acks.getString(i)).matches())throw new IOException();
        for(int i=0;i<out.length();i++){
            JSONObject item=out.getJSONObject(i);
            if(!peer.equals(item.get("node"))||!"out".equals(item.get("kind"))||item.optBoolean("delivered")
                    ||!ID.matcher(item.getString("id")).matches())throw new IOException();
            batch.put(new JSONObject().put("id",item.getString("id")).put("title",item.getString("title"))
                .put("body",item.getString("body")).put("room",item.optString("room","")));
        }
        return send(token,msg.put("node",peer).put("send",batch).put("ack",acks));
    }
}
