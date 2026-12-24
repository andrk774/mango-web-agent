import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.List;

/** For Mango's own, generated debug builds only. */
public final class SignDebug {
    public static void main(String[] args) throws Exception {
        char[] password = "android".toCharArray();
        KeyStore store = KeyStore.getInstance("JKS");
        try (FileInputStream file = new FileInputStream(args[0])) {
            store.load(file, password);
        }
        X509Certificate cert = (X509Certificate) store.getCertificate("mangodebug");
        var settings = new ApkSigner.SignerConfig.Builder(
            "MANGO", (PrivateKey) store.getKey("mangodebug", password), List.of(cert)).build();
        File signed = new File("result.apk");
        new ApkSigner.Builder(List.of(settings))
            .setInputApk(new File("base.apk")).setOutputApk(signed)
            .setV1SigningEnabled(true).setV2SigningEnabled(true)
            .setV3SigningEnabled(true).setV4SigningEnabled(false)
            .build().sign();
        var result = new ApkVerifier.Builder(signed).build().verify();
        if (!result.isVerified() || !result.isVerifiedUsingV2Scheme()
                || !result.getSignerCertificates().contains(cert)) {
            throw new IllegalStateException("APK verification failed " + result.getErrors());
        }
        System.out.println("Verified with apksig (v1=" + result.isVerifiedUsingV1Scheme()
            + ", v2=" + result.isVerifiedUsingV2Scheme()
            + ", v3=" + result.isVerifiedUsingV3Scheme() + ")");
    }
}
