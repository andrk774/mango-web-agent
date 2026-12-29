package app.mango.bridge;

import java.io.*;
import java.util.Base64;

/** One bounded transmission. No file name, path, URI or command arguments from HTML. */
final class AvInput377 implements Closeable {
    private File path;
    private OutputStream out;
    private int id, left;
    synchronized boolean begin(File cache, int seq, int size) {
        if (seq<=0 || size<0 || size>32*1024*1024 || path!=null) return false;
        try {
            path=File.createTempFile("mango-scan-", ".part", cache);
            out=new BufferedOutputStream(new FileOutputStream(path));
            id=seq;
            left=size;
            return true;
        } catch (IOException e) {close();return false;}
    }
    synchronized boolean chunk(int seq, String data) {
        if (out==null || seq!=id) return false;
        try {
            if(data==null || data.isEmpty() || data.length()>65536) throw new IOException();
            byte[] block=Base64.getDecoder().decode(data);
            if (block.length>left) throw new IOException();
            out.write(block);
            left-=block.length;
            return true;
        } catch (IOException | IllegalArgumentException e) {close();return false;}
    }
    synchronized File take(int seq) {
        if (seq!=id || out==null) return null;
        try {
            out.close();
            if (left!=0) return null;
            File result=path;
            path=null; // From here the background task owns the file.
            return result;
        } catch (IOException e) {return null;}
        finally {close();}
    }
    synchronized void abort(int seq) {if(seq==id)close();}
    @Override public synchronized void close() {
        try {if (out!=null)out.close();} catch (IOException ignored) {}
        if (path!=null)path.delete();
        path=null;out=null;id=left=0;
    }
}
