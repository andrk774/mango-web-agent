package app.mango.bridge;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import javax.net.ssl.HttpsURLConnection;
class BridgeTransport {
 public static void main(String[] args)throws Exception{
  var input=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));
  String line;
  while((line=input.readLine())!=null){
   HttpsURLConnection c=null;
   try{
    var data=line.split(" ",4);
    c=WorkshopWire.open(new URL("https://127.0.0.1:"+Integer.parseInt(data[0])),WorkshopWire.factory(data[1]));
    System.out.println(Base64.getEncoder().encodeToString(WorkshopWire.post(c,data[2],Base64.getDecoder().decode(data[3]))));
   }catch(Exception e){System.out.println("FAILED");}
   finally{if(c!=null)c.disconnect();}
  }
 }
}
