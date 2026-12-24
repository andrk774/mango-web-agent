package app.mango.bridge;
import java.io.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import com.android.apksig.ApkVerifier;

public class Service30Jvm {
    public static void main(String[] args) throws Exception{
        if(!PhoneReport.imei("490154203237518")||PhoneReport.imei("490154203237519")||PhoneReport.imei("000000000000000"))throw new AssertionError();
        String ref="{\"date\":\"2026-02-28\",\"source\":\"fixture\",\"items\":[{\"imei\":\"490154203237518\",\"status\":\"listed\"}]}";
        if(!ServiceActivity.reference(new ByteArrayInputStream(ref.getBytes()),"490154203237518").contains("есть ограничение"))throw new AssertionError();
        if(!ServiceActivity.verifyFile(new ByteArrayInputStream("abc".getBytes()),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad").contains("совпал"))throw new AssertionError();
        String out=ArtexService.findings(new JSONObject().put("temp",46.5).put("free",10).put("storage",200).put("tests",new JSONObject().put("rear","fail")));
        if(!out.contains("нагр")||!out.contains("10%")||!out.contains("камера"))throw new AssertionError();
        String signer=null;
        for(String path:args){
            var result=new ApkVerifier.Builder(new File(path)).build().verify();
            if(!result.isVerified()||!result.isVerifiedUsingV3Scheme())throw new AssertionError();
            String sha=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(result.getSignerCertificates().get(0).getEncoded()));
            if(signer!=null&&!signer.equals(sha))throw new AssertionError();
            System.out.println(path+" • "+sha);signer=sha;
        }
        System.out.println("OK • IMEI, local reference, checksum, rules, APK v3 and same certificate");
    }
}
