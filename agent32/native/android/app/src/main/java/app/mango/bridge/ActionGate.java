package app.mango.bridge;
import org.mango.controldeck.R;

/** Single pending proposal. Network traffic can only offer or withdraw a request. */
final class ActionGate {
    static final class Request {
        final String id, action, actor;
        final long until;
        Request(String id, String action, String actor, long until) {
            this.id=id; this.action=action; this.actor=actor; this.until=until;
        }
    }
    private Request pending;
    private long sequence, lastContact;

    static String label(String action) {
        LaunchApp app = LaunchApp.find(action);
        if (app != null) return "Открыть " + app.title;
        switch (action) {
            case "calculator": return "Открыть калькулятор";
            case "calendar": return "Открыть календарь";
            case "wifi": return "Открыть настройки Wi-Fi";
            case "bluetooth": return "Открыть настройки Bluetooth";
            case "display": return "Открыть настройки экрана";
            case "sound": return "Открыть настройки звука";
            case "louder": return "Увеличить громкость медиа на один шаг";
            case "quieter": return "Уменьшить громкость медиа на один шаг";
            default: return null;
        }
    }

    synchronized void update(boolean enabled, boolean ai, boolean apps, long now, String id, long seq,
                             String action, String actor, int ttl) {
        // Never revive a request after a missed heartbeat, even if the UI thread was paused.
        current(now);
        lastContact=now;
        if (!enabled || id==null || !id.matches("[0-9a-f]{32}") || ttl<1 || ttl>45
                || action==null || label(action)==null || seq<1
                || (!apps && LaunchApp.find(action)!=null)
                || !("pc".equals(actor) || (ai && "ai".equals(actor)))) {
            pending=null;
            return;
        }
        if (seq<=sequence) {
            if (seq!=sequence || pending==null || !pending.id.equals(id)
                    || !pending.action.equals(action) || !pending.actor.equals(actor) || now>=pending.until)
                pending=null;
            return;
        }
        sequence=seq;
        pending=new Request(id,action,actor,now+1000L*ttl);
    }

    synchronized Request current(long now) {
        if (pending!=null && (now>=pending.until || now-lastContact>7000)) pending=null;
        return pending;
    }

    synchronized boolean consume(Request request,long now) {
        if (request==null || current(now)!=request) return false;
        pending=null;
        return true;
    }

    synchronized void clear() { pending=null; }
}
