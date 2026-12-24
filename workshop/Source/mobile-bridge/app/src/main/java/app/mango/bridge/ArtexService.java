package app.mango.bridge;
import android.content.Context;
import org.json.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Small nearest-prototype classifier. No cloud model or prompt execution. */
final class ArtexService {
    static Set<String> words(String text){
        Set<String> out=new HashSet<>();
        for(String w:text.toLowerCase(Locale.ROOT).replace('ё','е').split("[^a-zа-я0-9]+"))
            if(w.length()>1&&!Arrays.asList("не","на","за","от","то","как","мне","или","что","очень","быстро").contains(w))
                out.add(w.substring(0,Math.min(5,w.length())));
        return out;
    }
    static String help(Context ctx,String query){
        try(InputStream in=ctx.getAssets().open("artex30.json")){
            ByteArrayOutputStream raw=new ByteArrayOutputStream();
            byte[] b=new byte[2048];int n;while((n=in.read(b))!=-1)raw.write(b,0,n);
            JSONArray samples=new JSONArray(raw.toString("UTF-8"));
            Set<String> request=words(query);
            double best=0; String reply="Уточните симптом. Например, «греется» или «тихий динамик».";
            for(int i=0;i<samples.length();i++){
                JSONArray sample=samples.getJSONArray(i);
                Set<String> group=words(sample.getString(1));int size=group.size();
                group.retainAll(request);
                double score=group.size()/Math.sqrt(Math.max(1,size*request.size()));
                if(score>best){best=score;reply=sample.getString(0)+"\n"+sample.getString(2);}
            }
            return reply;
        }catch(Exception e){return "Не удалось прочитать справочник Artex.";}
    }
    static String findings(JSONObject r){
        List<String> list=new ArrayList<>();
        double t=r.optDouble("temp");
        if(t>=45||"Перегрев".equals(r.optString("health")))list.add("Аккумулятор нагрет. Прервите зарядку и дайте устройству остыть.");
        if(r.optInt("level",100)<15)list.add("Низкий заряд. Отложите продолжительные тесты.");
        if(r.optLong("storage")>0&&r.has("free")&&r.optLong("free")<r.optLong("storage")*.1)list.add("На накопителе менее 10% свободного места. Проверьте копию перед очисткой.");
        JSONObject tests=r.optJSONObject("tests");
        if(tests!=null)for(Iterator<String> it=tests.keys();it.hasNext();) {
            String k=it.next();if("fail".equals(tests.optString(k)))list.add("Повторите тест «"+PhoneReport.labels.get(k)+"» после перезагрузки.");
        }
        if(list.isEmpty())list.add("По доступным показателям предупреждений нет. Для проверки компонентов пройдите ручные тесты.");
        return String.join("\n",list);
    }
}
