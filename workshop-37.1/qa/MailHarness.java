package app.mango.bridge;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.regex.Matcher;
import org.json.JSONObject;

final class MailHarness {
    public static void main(String[] args)throws Exception{
        File f=new File(args[0],"mail.json");
        MailCore mail=new MailCore(f,args[1]);mail.visible=true;
        BufferedReader input=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));
        String s;
        while((s=input.readLine())!=null){
            JSONObject d=new JSONObject(new String(Base64.getDecoder().decode(s),StandardCharsets.UTF_8)),r;
            try {
                String op=d.getString("op");
                if(op.equals("join")){
                    Matcher m=MailCore.QR.matcher(d.getString("qr"));
                    if(!m.matches()||!m.group(1).equals("127.0.0.1"))throw new IllegalArgumentException();
                    r=mail.joinValidated(m);
                }else if(op.equals("validate")){
                    Matcher m=MailCore.QR.matcher(d.getString("qr"));
                    if(!m.matches())throw new IOException();
                    MailCore.validate(m);r=new JSONObject().put("valid",true);
                }else if(op.equals("restart")){
                    mail.close();mail=new MailCore(f,args[1]);mail.visible=true;r=new JSONObject();
                }else r=mail.perform(d);
            }catch(Exception e){r=new JSONObject().put("error",e.getClass().getSimpleName());}
            System.out.println(Base64.getEncoder().encodeToString(r.toString().getBytes(StandardCharsets.UTF_8)));
        }
    }
}
