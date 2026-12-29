package app.mango.bridge;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Per-profile, on-device vault. Stored data has a separate WebCrypto password layer. */
final class Vault378 {
    private static final String STORE="AndroidKeyStore";
    private static final int LIMIT=384*1024;

    private static SecretKey key(String alias,boolean create) throws Exception {
        KeyStore store=KeyStore.getInstance(STORE);
        store.load(null);
        SecretKey current=(SecretKey)store.getKey(alias,null);
        if(current!=null)return current;
        if(!create)throw new IllegalStateException("Ключ защищённой папки недоступен.");
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,STORE);
        generator.init(new KeyGenParameterSpec.Builder(alias,
                KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }

    // The provider chooses a new IV. Record and field binding prevent ciphertext substitution.
    static byte[] protect(SecretKey key,String label,byte[] data,boolean reading) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        if(reading) {
            require(data.length>=28);
            cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,data,0,12));
        } else cipher.init(Cipher.ENCRYPT_MODE,key);
        cipher.updateAAD(label.getBytes(StandardCharsets.UTF_8));
        if(reading)return cipher.doFinal(data,12,data.length-12);
        byte[] iv=cipher.getIV();
        require(iv.length==12);
        byte[] encrypted=cipher.doFinal(data);
        byte[] result=Arrays.copyOf(iv,iv.length+encrypted.length);
        System.arraycopy(encrypted,0,result,iv.length,encrypted.length);
        return result;
    }

    private static void require(boolean ok) {
        if(!ok)throw new IllegalArgumentException("Проверьте данные защищённой папки.");
    }

    private static byte[] decode(JSONObject input,String field,int min,int max) throws Exception {
        Object value=input.get(field);
        require(value instanceof String && ((String)value).length()<=4*((max+2)/3));
        byte[] data=Base64.getDecoder().decode((String)value);
        require(data.length>=min && data.length<=max);
        return data;
    }

    private static String encode(byte[] data){return Base64.getEncoder().encodeToString(data);}

    private static JSONObject run(SQLiteDatabase db,String alias,JSONObject request) throws Exception {
        String op=request.getString("action");
        JSONObject result=new JSONObject();
        int count,used;
        try(Cursor c=db.rawQuery("SELECT COUNT(*),COALESCE(SUM(length(body)),0) FROM records",null)){
            require(c.moveToFirst());count=c.getInt(0);used=c.getInt(1);
        }
        if("header".equals(op)&&count==0)return result.put("header",JSONObject.NULL);
        if("create".equals(op)) {
            if(count!=0)throw new IllegalArgumentException("Папка уже создана. Войдите заново.");
            byte[] proof=decode(request,"proof",32,32),header=decode(request,"header",76,76);
            byte[] data=Arrays.copyOf(proof,108);
            System.arraycopy(header,0,data,32,76);
            ContentValues fields=new ContentValues();
            fields.put("id","header");
            fields.put("meta",protect(key(alias,true),"header",data,false));
            db.insertOrThrow("records",null,fields);
            return result;
        }
        SecretKey secret=key(alias,false);
        byte[] token;
        try(Cursor c=db.rawQuery("SELECT meta FROM records WHERE id='header'",null)){
            require(c.moveToFirst());
            token=protect(secret,"header",c.getBlob(0),true);
            require(token.length==108);
        }
        if("header".equals(op))return result.put("header",encode(Arrays.copyOfRange(token,32,108)));
        require(MessageDigest.isEqual(Arrays.copyOf(token,32),decode(request,"proof",32,32)));
        if("list".equals(op)) {
            JSONArray items=new JSONArray();
            try(Cursor c=db.rawQuery("SELECT id,meta FROM records WHERE id!='header' ORDER BY rowid DESC",null)){
                while(c.moveToNext()){
                    String id=c.getString(0);
                    String value=encode(protect(secret,id+"/meta",c.getBlob(1),true));
                    items.put(new JSONObject().put("id",id).put("meta",value));
                }
            }
            return result.put("items",items);
        }
        String id=request.getString("id");
        require(id.matches("[0-9a-f]{32}"));
        if("put".equals(op)){
            byte[] meta=decode(request,"meta",29,2048),data=decode(request,"data",28,LIMIT+28);
            if(count>=65 || used+data.length+28>64*1024*1024)
                throw new IllegalArgumentException("В папке уже 64 копии.");
            ContentValues fields=new ContentValues();
            fields.put("id",id);
            fields.put("meta",protect(secret,id+"/meta",meta,false));
            fields.put("body",protect(secret,id+"/body",data,false));
            db.insertOrThrow("records",null,fields);
            return result;
        }
        if("get".equals(op)){
            try(Cursor c=db.rawQuery("SELECT body FROM records WHERE id=?",new String[]{id})){
                require(c.moveToFirst());
                return result.put("data",encode(protect(secret,id+"/body",c.getBlob(0),true)));
            }
        }
        if("remove".equals(op)){
            require(Boolean.TRUE.equals(request.opt("approved")));
            require(db.delete("records","id=?",new String[]{id})==1);
            return result;
        }
        throw new IllegalArgumentException("Неизвестное действие с защищённой папкой.");
    }

    static synchronized JSONObject command(Context context,String profile,JSONObject request) throws Exception {
        require(profile!=null && profile.matches("local|[a-f0-9]{32}"));
        String alias="Mango.Vault378."+profile;
        File file=new File(context.getNoBackupFilesDir(),alias+".sqlite3");
        try(SQLiteDatabase db=SQLiteDatabase.openOrCreateDatabase(file,null)){
            db.beginTransaction();
            try {
                db.execSQL("CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,meta BLOB NOT NULL,body BLOB)");
                JSONObject result=run(db,alias,request);
                db.setTransactionSuccessful();
                return result;
            } finally {db.endTransaction();}
        }
    }
}
