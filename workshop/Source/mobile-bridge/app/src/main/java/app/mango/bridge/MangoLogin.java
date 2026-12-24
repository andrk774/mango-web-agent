package app.mango.bridge;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import net.openid.appauth.*;
import org.json.JSONObject;

/** Native public OAuth client. No provider cookies, password or tokens are stored on disk. */
public final class MangoLogin extends Activity {
    static final String CLIENT="mango-mobile-bridge", CALLBACK="app.mango.bridge:/oauth2redirect";
    private static AuthorizationRequest pending;
    private static String endpoint;
    private static long started,until;
    private static String display;
    private static int generation;
    private TextView message;
    private EditText host;
    static void clear(){generation++;display=null;pending=null;endpoint=null;until=0;}
    static String status(){
        if(display==null||SystemClock.elapsedRealtime()>=until)return "Вход необязателен. Нужен адрес сервера Mango ID, доступный телефону по HTTPS.";
        return display+" · вход подтверждён. Доступ к файлам подтверждается отдельно.";
    }
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);
        LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
        int dp=Math.round(22*getResources().getDisplayMetrics().density);body.setPadding(dp,dp*3,dp,dp);
        TextView title=new TextView(this);title.setText("Mango ID");title.setTextSize(28);body.addView(title);
        message=new TextView(this);message.setTextSize(16);message.setText("Введите проверенный адрес вашего сервера. Для входа откроется системный браузер.");body.addView(message);
        host=new EditText(this);host.setSingleLine();host.setText("https://id.mango.home.arpa");host.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI);body.addView(host);
        Button login=new Button(this);login.setAllCaps(false);login.setText("Войти через браузер");login.setFilterTouchesWhenObscured(true);
        login.setOnClickListener(v->launch());body.addView(login);
        Button back=new Button(this);back.setText("Назад");back.setOnClickListener(v->{pending=null;finish();});body.addView(back);
        setContentView(body);handle(getIntent());
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);handle(i);}
    private void launch(){
        try{
            URI u=new URI(host.getText().toString().trim());
            if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||
              (!u.getPath().isEmpty()&&!u.getPath().equals("/"))||u.getHost().endsWith(".localhost")||u.getHost().equals("localhost"))throw new IOException();
            clear();endpoint="https://"+u.getRawAuthority()+"/realms/mango-ecosystem";
            String base=endpoint+"/protocol/openid-connect/";
            AuthorizationServiceConfiguration config=new AuthorizationServiceConfiguration(Uri.parse(base+"auth"),Uri.parse(base+"token"));
            pending=new AuthorizationRequest.Builder(config,CLIENT,ResponseTypeValues.CODE,Uri.parse(CALLBACK)).setScope("openid profile").build();
            if(!"S256".equals(pending.codeVerifierChallengeMethod)||pending.state==null)throw new IOException();
            started=SystemClock.elapsedRealtime();
            startActivity(new Intent(Intent.ACTION_VIEW,pending.toUri()).addCategory(Intent.CATEGORY_BROWSABLE));
        }catch(Exception e){pending=null;message.setText("Проверьте HTTPS-адрес без пути, доступность браузера и адрес сервера в локальной сети.");}
    }
    private void handle(Intent i){
        Uri u=i.getData();if(u==null)return;
        setIntent(new Intent());
        AuthorizationRequest req=pending;
        if(req==null||!CALLBACK.equals(u.buildUpon().clearQuery().fragment(null).build().toString())||u.getFragment()!=null||
          SystemClock.elapsedRealtime()-started>300000||u.getQueryParameters("state").size()!=1||!req.state.equals(u.getQueryParameter("state"))){
            message.setText("Ссылка входа недействительна или устарела.");return;
        }
        pending=null;
        if(u.getQueryParameter("error")!=null||u.getQueryParameters("code").size()!=1||u.getQueryParameters("iss").size()>1||
          (u.getQueryParameter("iss")!=null&&!endpoint.equals(u.getQueryParameter("iss")))){
            message.setText("Вход отменён или отклонён.");return;
        }
        String issuer=endpoint;int version=generation;
        message.setText("Подтверждаю вход…");
        new Thread(()->{
            try{
                // Only consume the one-time code. Never trust claims supplied in the redirect.
                Uri clean=Uri.parse(CALLBACK).buildUpon().appendQueryParameter("code",u.getQueryParameter("code")).appendQueryParameter("state",req.state).build();
                AuthorizationResponse res=new AuthorizationResponse.Builder(req).fromUri(clean).build();
                Map<String,String> params=new HashMap<>(res.createTokenExchangeRequest().getRequestParameters());
                params.put("client_id",CLIENT);
                if(!req.codeVerifier.equals(params.get("code_verifier")))throw new IOException();
                StringBuilder form=new StringBuilder();
                for(Map.Entry<String,String> e:params.entrySet()){
                    if(form.length()>0)form.append("&");
                    form.append(URLEncoder.encode(e.getKey(),"UTF-8")).append("=").append(URLEncoder.encode(e.getValue(),"UTF-8"));
                }
                String base=issuer+"/protocol/openid-connect/";
                JSONObject token=request(base+"token",form.toString(),null);
                if(!"Bearer".equalsIgnoreCase(token.getString("token_type")))throw new IOException();
                JSONObject who=request(base+"userinfo",null,token.getString("access_token"));
                if(who.getString("sub").isEmpty())throw new IOException();
                long ttl=Math.min(900L,Math.max(0L,token.optLong("expires_in",300)));
                String label=who.optString("preferred_username","Mango ID")+" · "+URI.create(issuer).getHost();
                runOnUiThread(()->{if(version==generation&&!isDestroyed()&&!isFinishing()){
                    display=label;until=SystemClock.elapsedRealtime()+1000*ttl;finish();
                }});
            }catch(Exception e){runOnUiThread(()->message.setText("Вход не подтверждён. Проверьте сертификат, адрес и клиент mango-mobile-bridge."));}
        }).start();
    }
    private JSONObject request(String url,String form,String token)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try{
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(15000);c.setUseCaches(false);
            if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
            if(form!=null){
                c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
                try(OutputStream out=c.getOutputStream()){out.write(form.getBytes("UTF-8"));}
            }
            return DirectActivity.json(c);
        }finally{c.disconnect();}
    }
}
