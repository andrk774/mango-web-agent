package app.mango.bridge;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Report only what Android makes visible. No usage logs, system app inventory or special grants. */
final class GuardPermissions {
    static String read(PackageManager manager,String self) {
        JSONArray result=new JSONArray();
        try {
            for(PackageInfo info:manager.getInstalledPackages(PackageManager.GET_PERMISSIONS)){
                ApplicationInfo app=info.applicationInfo;
                if(app==null || ((app.flags&ApplicationInfo.FLAG_SYSTEM)!=0 && !self.equals(info.packageName)))continue;
                String label=info.packageName;
                try{
                    String display=app.loadLabel(manager).toString().replaceAll("[\\p{Cc}\\p{Cf}]","").trim();
                    if(!display.isEmpty())label=display.substring(0,Math.min(display.length(),150));
                } catch(RuntimeException ignored){}
                JSONArray requested=new JSONArray(),granted=new JSONArray();
                int[] flags=info.requestedPermissionsFlags;
                if(info.requestedPermissions!=null)for(int i=0;i<info.requestedPermissions.length;i++){
                    String name=info.requestedPermissions[i];
                    if(name==null)continue;
                    requested.put(name);
                    if(flags!=null && i<flags.length && (flags[i]&PackageInfo.REQUESTED_PERMISSION_GRANTED)!=0)
                        granted.put(name);
                }
                result.put(new JSONObject().put("label",label).put("packageName",info.packageName)
                    .put("requested",requested).put("granted",granted));
            }
            return result.toString();
        } catch(RuntimeException | JSONException ex){return "[]";}
    }
}
