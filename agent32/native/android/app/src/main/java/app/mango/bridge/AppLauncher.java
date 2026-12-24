package app.mango.bridge;
import org.mango.controldeck.R;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;

/** Called only by a visible Activity after a local user tap. */
final class AppLauncher {
    private AppLauncher() {}

    static void open(Activity activity, LaunchApp app) {
        PackageManager pm = activity.getPackageManager();
        Intent resolved = pm.getLaunchIntentForPackage(app.packageName);
        ComponentName component = resolved == null ? null : resolved.getComponent();
        if (component == null || !app.packageName.equals(component.getPackageName()))
            throw new ActivityNotFoundException(app.title);
        // No URL, flags, extras or component names supplied by the controller.
        activity.startActivity(resolved);
    }
}
