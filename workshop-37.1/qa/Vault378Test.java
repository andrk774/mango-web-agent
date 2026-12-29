package app.mango.bridge;

import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

/** Host AES/GCM provider. AndroidKeyStore and the Android framework require an actual device. */
public final class Vault378Test {
    public static void main(String[] args) throws Exception {
        KeyGenerator gen=KeyGenerator.getInstance("AES");gen.init(256);
        SecretKey key=gen.generateKey();
        byte[] input=new byte[384*1024+28];
        Arrays.fill(input,(byte)23);
        byte[] sealed=Vault378.protect(key,"test/body",input,false);
        if(sealed.length!=input.length+28||!Arrays.equals(input,Vault378.protect(key,"test/body",sealed,true)))
            throw new AssertionError("round trip");
        try {
            Vault378.protect(key,"test/meta",sealed,true);
            throw new AssertionError("field mismatch");
        } catch(GeneralSecurityException expected) {}
        sealed[36]^=1;
        try {
            Vault378.protect(key,"test/body",sealed,true);
            throw new AssertionError("changed copy");
        } catch(GeneralSecurityException expected) {}
        System.out.println("PASS AES-GCM round trip, field binding and modified bytes");
    }
}
