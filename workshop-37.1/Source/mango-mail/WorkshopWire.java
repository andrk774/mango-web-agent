package app.mango.bridge;
import java.net.*;
import java.io.*;
import java.security.*;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import javax.net.ssl.*;
/** The same transport runs in Bridge and in the desktop interoperability tests. */
final class WorkshopWire {
    static final int LIMIT=13*1024*1024;
    static String fingerprint(X509Certificate cert) throws GeneralSecurityException {
        StringBuilder hex=new StringBuilder();
        for(byte b:MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()))
            hex.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return hex.toString();
    }
    static SSLSocketFactory factory(String pin) throws Exception {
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
        return context.getSocketFactory();
    }
    static HttpsURLConnection open(URL url,SSLSocketFactory tls) throws Exception {
        HttpsURLConnection c=(HttpsURLConnection)new URL(url,"/v1/sync").openConnection(Proxy.NO_PROXY);
        c.setSSLSocketFactory(tls);c.setConnectTimeout(4500);c.setReadTimeout(15000);
        c.setInstanceFollowRedirects(false);c.setUseCaches(false);return c;
    }
    static byte[] post(HttpsURLConnection con,String token,byte[] request) throws Exception {
            if(!token.matches("[a-zA-Z0-9_-]{43}"))throw new IOException();
            con.setRequestMethod("POST");con.setDoOutput(true);
            con.setRequestProperty("Content-Type","application/json");
            con.setRequestProperty("Authorization","Bearer "+token);
            if(request.length>LIMIT)throw new IOException();
            con.setFixedLengthStreamingMode(request.length);
            try(OutputStream os=con.getOutputStream()){os.write(request);}
            if(con.getResponseCode()!=200)throw new IOException();
            ByteArrayOutputStream b=new ByteArrayOutputStream();
            try(InputStream in=con.getInputStream()){
                byte[] buf=new byte[32768];
                for(int n;(n=in.read(buf))!=-1;){if(b.size()+n>LIMIT)throw new IOException();b.write(buf,0,n);}
            }
            return b.toByteArray();
    }
}
