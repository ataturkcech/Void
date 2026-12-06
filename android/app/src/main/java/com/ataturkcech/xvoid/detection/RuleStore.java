package com.ataturkcech.xvoid.detection;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Loads, validates, persists, and rolls back versioned surface classification rules.
 */
public final class RuleStore {

    public static final class UpdateResult {
        public final boolean success;
        public final int activeVersion;
        public final String error;

        public UpdateResult(boolean success, int activeVersion, String error) {
            this.success = success;
            this.activeVersion = activeVersion;
            this.error = error == null ? "" : error;
        }
    }

    private static final String ASSET_PATH = "surface_rules.json";
    private static final String ACTIVE_FILE = "void_surface_rules_active.json";
    private static final String BACKUP_FILE = "void_surface_rules_backup.json";

    private final File storageDir;
    private final String bundledJson;
    private volatile RuleSet activeRuleSet;
    private volatile RuleSet lastGoodRuleSet;

    public RuleStore(Context context) {
        this.storageDir = context.getFilesDir();
        this.bundledJson = readAsset(context, ASSET_PATH);
        init();
    }

    /**
     * Constructor for JVM unit tests without Android Context.
     */
    public RuleStore(File storageDir, String bundledJson) {
        this.storageDir = storageDir;
        this.bundledJson = bundledJson;
        init();
    }

    private void init() {
        RuleSet bundled = null;
        try {
            bundled = RuleSet.fromJson(bundledJson);
        } catch (Throwable t) {
            throw new IllegalStateException("Bundled surface_rules.json is invalid", t);
        }

        RuleSet persisted = null;
        if (storageDir != null) {
            String activeText = readFile(new File(storageDir, ACTIVE_FILE));
            if (activeText != null) {
                try {
                    persisted = RuleSet.fromJson(activeText);
                } catch (Throwable ignored) {
                    // Active file corrupted; try backup
                    String backupText = readFile(new File(storageDir, BACKUP_FILE));
                    if (backupText != null) {
                        try {
                            persisted = RuleSet.fromJson(backupText);
                        } catch (Throwable ignored2) {
                        }
                    }
                }
            }
        }

        if (persisted != null && persisted.version >= bundled.version) {
            this.activeRuleSet = persisted;
            this.lastGoodRuleSet = bundled;
        } else {
            this.activeRuleSet = bundled;
            this.lastGoodRuleSet = bundled;
        }
    }

    public RuleSet getActiveRuleSet() {
        return activeRuleSet;
    }

    /**
     * Attempts to apply a remote/new JSON rule set.
     * Validates schema and rolls back automatically if invalid.
     */
    public synchronized UpdateResult updateRules(String newJson) {
        RuleSet previous = this.activeRuleSet;
        try {
            RuleSet candidate = RuleSet.fromJson(newJson);
            if (storageDir != null) {
                if (previous != null) {
                    String prevJson = readFile(new File(storageDir, ACTIVE_FILE));
                    if (prevJson != null) {
                        writeFileAtomic(new File(storageDir, BACKUP_FILE), prevJson);
                    }
                }
                writeFileAtomic(new File(storageDir, ACTIVE_FILE), newJson);
            }
            this.lastGoodRuleSet = previous;
            this.activeRuleSet = candidate;
            return new UpdateResult(true, candidate.version, "");
        } catch (Throwable t) {
            rollbackToLastGood();
            return new UpdateResult(false, this.activeRuleSet.version, t.getMessage());
        }
    }

    public synchronized void rollbackToLastGood() {
        if (this.lastGoodRuleSet != null) {
            this.activeRuleSet = this.lastGoodRuleSet;
        } else {
            try {
                this.activeRuleSet = RuleSet.fromJson(bundledJson);
            } catch (Throwable ignored) {
            }
        }
        if (storageDir != null) {
            File active = new File(storageDir, ACTIVE_FILE);
            if (active.exists()) {
                //noinspection ResultOfMethodCallIgnored
                active.delete();
            }
        }
    }

    private static String readAsset(Context context, String path) {
        try (InputStream is = context.getAssets().open(path)) {
            return readStream(is);
        } catch (Throwable t) {
            return "";
        }
    }

    private static String readFile(File file) {
        if (file == null || !file.exists()) return null;
        try (InputStream is = new FileInputStream(file)) {
            return readStream(is);
        } catch (Throwable t) {
            return null;
        }
    }

    private static String readStream(InputStream is) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void writeFileAtomic(File target, String content) throws Exception {
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
        try (FileOutputStream fos = new FileOutputStream(tmp)) {
            fos.write(content.getBytes(StandardCharsets.UTF_8));
            fos.getFD().sync();
        }
        if (target.exists()) {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        }
        if (!tmp.renameTo(target)) {
            throw new IllegalStateException("Failed to rename rules temp file");
        }
    }
}
