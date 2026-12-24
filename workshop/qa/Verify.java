import com.android.apksig.ApkVerifier;
import java.io.File;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Arrays;
class Verify {
    public static void main(String[] paths)throws Exception{
        byte[] previous=null;
        if(paths.length!=2)throw new IllegalArgumentException("old new");
        for(String path:paths){
            var r=new ApkVerifier.Builder(new File(path)).build().verify();
            if(!r.isVerified()||r.getSignerCertificates().size()!=1)throw new Exception("Invalid APK");
            var cert=r.getSignerCertificates().get(0).getEncoded();
            if(previous!=null&&!Arrays.equals(previous,cert))throw new Exception("Different certificate");
            previous=cert;
            System.out.println(new File(path).getName()+" v3="+r.isVerifiedUsingV3Scheme()+" SHA-256 "+HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(cert)));
        }
    }
}
