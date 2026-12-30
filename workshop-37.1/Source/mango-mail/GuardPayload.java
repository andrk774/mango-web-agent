package app.mango.bridge;

import java.io.*;
import java.util.Base64;
import java.util.Locale;

/** Private staging for a single export. Bytes stay behind an open descriptor until SAF confirms. */
final class GuardPayload implements Closeable {
    private static final int MAX_BYTES=32*1024*1024, CHUNK=96*1024;
    private RandomAccessFile file;
    private int expected;
    private boolean sealed,documentText,documentWord;
    private static final String WORD_MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    String name,mime;

    boolean begin(File cache,String value,int size) {
        if(file!=null || size<0 || size>MAX_BYTES || value==null || value.length()>140 ||
           value.startsWith(".") || value.indexOf('.')<1 || value.contains("/") || value.contains("\\"))return false;
        if("Mango-Security.json".equalsIgnoreCase(value) && size>4*1024*1024)return false;
        documentText="Mango-Document.txt".equalsIgnoreCase(value)||"Mango-Document-Report.txt".equalsIgnoreCase(value);
        documentWord="Mango-Document.docx".equalsIgnoreCase(value);
        if((documentText&&size>1024*1024)||(documentWord&&size>4*1024*1024))return false;
        name=value.replaceAll("[^a-zA-Zа-яА-ЯёЁ0-9._ ()-]","_");
        mime=switch (name.substring(name.lastIndexOf('.')+1).toLowerCase(Locale.ROOT)) {
            case "bin" -> "application/octet-stream";
            case "zip" -> "application/zip";
            case "json" -> "application/json";
            case "txt" -> "text/plain";
            case "docx" -> documentWord ? WORD_MIME : null;
            case "csv" -> "text/csv";
            default -> null;
        };
        if(mime==null)return false;
        try {
            File temp=File.createTempFile("guard-",".part",cache);
            try {file=new RandomAccessFile(temp,"rw");}
            finally {
                // On Android, unlink while open. Process death cannot leave recoverable copies in cache.
                if(!temp.delete())throw new IOException();
            }
            expected=size;sealed=false;
            return true;
        } catch(IOException | SecurityException ex){close();return false;}
    }

    boolean append(String data) {
        if(file==null || sealed || data==null || data.length()>CHUNK*4/3)return false;
        try {
            byte[] bytes=Base64.getDecoder().decode(data);
            if(bytes.length==0 || bytes.length!=Math.min(CHUNK,expected-file.getFilePointer()))return false;
            file.write(bytes);
            return true;
        } catch(IOException | IllegalArgumentException ex){return false;}
    }

    boolean seal(){
        if(file==null || sealed)return false;
        try{
            if(file.length()!=expected)return false;
            if(documentText){
                file.seek(0);
                byte[] raw=new byte[expected];
                file.readFully(raw);
                java.nio.charset.StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(raw));
            }else if(documentWord){
                file.seek(0);
                if(file.readInt()!=0x504b0304)return false;
            }
            return sealed=true;
        }
        catch(IOException ex){return false;}
    }
    void writeTo(OutputStream out) throws IOException {
        if(!sealed || file==null)throw new IOException();
        file.seek(0);
        byte[] buf=new byte[65536];
        for(int n=expected;n>0;){
            int len=Math.min(n,buf.length);
            file.readFully(buf,0,len);out.write(buf,0,len);n-=len;
        }
        out.flush();
    }
    @Override public void close(){
        if(file!=null)try{file.close();}catch(IOException ignored){}
        file=null;sealed=false;
    }
}
