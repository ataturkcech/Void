package com.ataturkcech.xvoid.detection;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.List;

/**
 * Local, opt-in diagnostics log for state transitions, watchdog events, and structural
 * "unknown screen" captures. Never stores message text, usernames, or screen content.
 */
public final class DiagnosticsLogger {

    private static final int MAX_ENTRIES = 250;
    private static final String LOG_FILE = "void_detection_diagnostics.json";

    private final File storageDir;
    private final ArrayDeque<JSONObject> entries = new ArrayDeque<>();
    private boolean enabled = false;

    public DiagnosticsLogger(Context context) {
        this.storageDir = context != null ? context.getFilesDir() : null;
    }

    public DiagnosticsLogger(File storageDir) {
        this.storageDir = storageDir;
    }

    public synchronized void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public synchronized boolean isEnabled() {
        return enabled;
    }

    public synchronized void logTransition(
            String packageName,
            SurfaceClassifier.SurfaceState fromState,
            SurfaceClassifier.SurfaceState toState,
            List<String> signals,
            String reason,
            long elapsedMs
    ) {
        if (!enabled) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", "transition");
            obj.put("elapsedMs", elapsedMs);
            obj.put("pkg", packageName == null ? "" : packageName);
            obj.put("from", fromState != null ? fromState.name() : "UNKNOWN");
            obj.put("to", toState != null ? toState.name() : "UNKNOWN");
            obj.put("signals", signals != null ? new JSONArray(signals) : new JSONArray());
            obj.put("reason", reason == null ? "" : reason);
            appendEntry(obj);
        } catch (Throwable ignored) {
        }
    }

    public synchronized void logWatchdogEvent(String eventName, String detail, long elapsedMs) {
        try {
            // Always log watchdog / anti-bypass events visibly
            JSONObject obj = new JSONObject();
            obj.put("type", "watchdog");
            obj.put("elapsedMs", elapsedMs);
            obj.put("event", eventName == null ? "" : eventName);
            obj.put("detail", detail == null ? "" : detail);
            appendEntry(obj);
        } catch (Throwable ignored) {
        }
    }

    /**
     * Captures ONLY structural metadata (viewId, className, bounds, flags) for an UNKNOWN layout.
     * Text, contentDescription, and hintText are strictly omitted for privacy.
     */
    public synchronized void logUnknownStructure(String packageName, String activityClass, NodeSnapshot root, long elapsedMs) {
        if (!enabled || root == null) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("type", "unknown_structure");
            obj.put("elapsedMs", elapsedMs);
            obj.put("pkg", packageName == null ? "" : packageName);
            obj.put("activity", activityClass == null ? "" : activityClass);

            JSONArray nodesArr = new JSONArray();
            for (NodeSnapshot n : root.flatten(40)) {
                JSONObject nObj = new JSONObject();
                nObj.put("id", n.viewId);
                nObj.put("cls", n.className);
                nObj.put("scroll", n.scrollable);
                nObj.put("sel", n.selected);
                nObj.put("edit", n.editable);
                nObj.put("w", n.width());
                nObj.put("h", n.height());
                nodesArr.put(nObj);
            }
            obj.put("nodes", nodesArr);
            appendEntry(obj);
        } catch (Throwable ignored) {
        }
    }

    public synchronized String exportJson() {
        JSONArray arr = new JSONArray();
        for (JSONObject o : entries) {
            arr.put(o);
        }
        return arr.toString();
    }

    public synchronized void clear() {
        entries.clear();
        if (storageDir != null) {
            File f = new File(storageDir, LOG_FILE);
            if (f.exists()) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private void appendEntry(JSONObject obj) {
        while (entries.size() >= MAX_ENTRIES) {
            entries.pollFirst();
        }
        entries.addLast(obj);
        if (storageDir != null) {
            try (FileOutputStream fos = new FileOutputStream(new File(storageDir, LOG_FILE))) {
                fos.write(exportJson().getBytes(StandardCharsets.UTF_8));
            } catch (Throwable ignored) {
            }
        }
    }
}
