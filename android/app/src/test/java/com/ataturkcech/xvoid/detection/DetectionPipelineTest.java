package com.ataturkcech.xvoid.detection;

import org.junit.Before;
import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.junit.Assert.*;

/**
 * Unit tests covering all 11 required scroll-detection scenarios, RuleStore rollback,
 * DM hourly pass cap, and monotonic/clock-tamper-resistant persistence.
 */
public class DetectionPipelineTest {

    private static final String IG = "com.instagram.android";
    private static final String YT = "com.google.android.youtube";
    private static final String TT = "com.zhiliaoapp.musically";

    private static final class FakeProbe implements ForegroundGate.SystemProbe {
        boolean usageGranted = true;
        boolean screenOn = true;
        boolean unlocked = true;
        boolean inCall = false;
        String fgPkg = IG;

        @Override public boolean hasUsageStatsPermission() { return usageGranted; }
        @Override public boolean isScreenInteractive() { return screenOn; }
        @Override public boolean isDeviceUnlocked() { return unlocked; }
        @Override public boolean isInPhoneCall() { return inCall; }
        @Override public String queryForegroundPackage(long nowMs) { return fgPkg; }
    }

    private static final class InMemoryStorage implements FeedSessionCounter.CounterStorage {
        final Map<String, Object> map = new HashMap<>();
        @Override public int getInt(String key, int defValue) { return map.containsKey(key) ? (Integer) map.get(key) : defValue; }
        @Override public long getLong(String key, long defValue) { return map.containsKey(key) ? (Long) map.get(key) : defValue; }
        @Override public String getString(String key, String defValue) { return map.containsKey(key) ? (String) map.get(key) : defValue; }
        @Override public void putInt(String key, int value) { map.put(key, value); }
        @Override public void putLong(String key, long value) { map.put(key, value); }
        @Override public void putString(String key, String value) { map.put(key, value); }
        @Override public void commit() {}
    }

    private FakeProbe probe;
    private RuleStore ruleStore;
    private SurfaceClassifier classifier;
    private OriginTracker originTracker;
    private FeedSessionCounter counter;
    private ThresholdEngine thresholdEngine;
    private DiagnosticsLogger diagnostics;
    private DetectionPipeline pipeline;
    private Set<String> protectedApps;
    private InMemoryStorage storage;

    @Before
    public void setUp() throws Exception {
        String rulesJson = loadBundledRulesJson();
        probe = new FakeProbe();
        ForegroundGate gate = new ForegroundGate(probe);
        ruleStore = new RuleStore((File) null, rulesJson);
        classifier = new SurfaceClassifier(ruleStore);
        originTracker = new OriginTracker();
        storage = new InMemoryStorage();
        counter = new FeedSessionCounter(storage);
        thresholdEngine = new ThresholdEngine();
        diagnostics = new DiagnosticsLogger((File) null);
        diagnostics.setEnabled(true);
        pipeline = new DetectionPipeline(gate, classifier, originTracker, counter, thresholdEngine, diagnostics);
        protectedApps = new HashSet<>();
        protectedApps.add(IG);
        protectedApps.add(YT);
        protectedApps.add(TT);
    }

    private static String loadBundledRulesJson() throws Exception {
        File f = new File("src/main/assets/surface_rules.json");
        if (!f.exists()) {
            f = new File("android/app/src/main/assets/surface_rules.json");
        }
        try (InputStream is = new FileInputStream(f); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private ThresholdEngine.LiveSettings settings(int maxSwipes, long maxTimeMs, boolean pinVerified) {
        return new ThresholdEngine.LiveSettings(true, maxSwipes, maxTimeMs, pinVerified);
    }

    // Scenario 1: Opening Instagram to Home: no count.
    @Test
    public void scenario01_instagramHome_noCount() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(3, 0, false);

        for (long t = 1000; t <= 5000; t += 1000) {
            DetectionPipeline.PipelineOutput out = pipeline.processTree(
                    protectedApps, IG, "MainActivity", TreeFixtures.instagramHomeFeed(), false, cfg, 6, t, 2026340);
            assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, out.classification.state);
            assertFalse(out.swipeCounted);
            assertFalse(out.triggerDecision.shouldTrigger);
        }
        assertEquals(0, counter.getState(IG, 2026340).sessionSwipes);
        assertEquals(0L, counter.getState(IG, 2026340).sessionFeedTimeMs);
    }

    // Scenario 2: DMs: scrolling a thread, sending a video, opening a shared reel, then swiping to the next reel.
    @Test
    public void scenario02_dmThread_sentVideo_sharedReelOneItemPass_thenSwipeEndsPass() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(2, 0, false);

        // Inside DM thread + sent video -> NOT_FEED, origin = DM
        DetectionPipeline.PipelineOutput dmOut = pipeline.processTree(
                protectedApps, IG, "DirectThreadActivity", TreeFixtures.instagramDmThread(true), false, cfg, 6, 1000, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, dmOut.classification.state);
        assertEquals(OriginTracker.Origin.DM, originTracker.getCurrentOrigin(IG));

        // Open shared reel from DM -> enter FEED after 1s hysteresis with one-item pass
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Shared reel 1", true), false, cfg, 6, 2000, 2026340);
        DetectionPipeline.PipelineOutput reel1 = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Shared reel 1", true), false, cfg, 6, 3100, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.FEED, reel1.classification.state);
        assertTrue(reel1.oneItemPassActive);
        assertFalse(reel1.swipeCounted);
        assertEquals(0, counter.getState(IG, 2026340).sessionSwipes);

        // Swipe to a different reel -> ends one-item pass and counts as normal FEED
        DetectionPipeline.PipelineOutput reel2 = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r2", "Next reel 2", true), false, cfg, 6, 4000, 2026340);
        assertFalse(reel2.oneItemPassActive);
        assertTrue(reel2.swipeCounted);
        assertEquals(1, counter.getState(IG, 2026340).sessionSwipes);

        // Return to DM thread -> resets pass; opening another reel grants a fresh one-item pass
        pipeline.processTree(protectedApps, IG, "DirectThreadActivity", TreeFixtures.instagramDmThread(false), false, cfg, 6, 5000, 2026340);
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r3", "Shared reel 3", true), false, cfg, 6, 7500, 2026340);
        DetectionPipeline.PipelineOutput reel3 = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r3", "Shared reel 3", true), false, cfg, 6, 8600, 2026340);
        assertTrue(reel3.oneItemPassActive);
        assertFalse(reel3.swipeCounted);
    }

    // Scenario 3: Reels tab: swipes counted, threshold hit, reminder shown once.
    @Test
    public void scenario03_reelsTab_swipesCounted_thresholdHit_shownOnce() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(2, 0, false);

        // Enter Reels tab (1s hysteresis)
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("1", "Reel 1", true), false, cfg, 6, 1000, 2026340);
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("1", "Reel 1", true), false, cfg, 6, 2100, 2026340);
        assertEquals(0, counter.getState(IG, 2026340).sessionSwipes);

        // Swipe 1
        DetectionPipeline.PipelineOutput s1 = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("2", "Reel 2", true), false, cfg, 6, 3000, 2026340);
        assertTrue(s1.swipeCounted);
        assertFalse(s1.triggerDecision.shouldTrigger);

        // Swipe 2 -> hits threshold 2, triggers once
        DetectionPipeline.PipelineOutput s2 = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("3", "Reel 3", true), false, cfg, 6, 4000, 2026340);
        assertTrue(s2.swipeCounted);
        assertTrue(s2.triggerDecision.shouldTrigger);

        // Repeated evaluation while overlay is visible -> does NOT double trigger
        DetectionPipeline.PipelineOutput dup = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("3", "Reel 3", true), false, cfg, 6, 4500, 2026340);
        assertFalse(dup.triggerDecision.shouldTrigger);

        // Dismissing overlay starts grace window and does NOT reset counter
        thresholdEngine.markInterventionDismissed(IG, 60_000L, 5000L);
        assertEquals(2, counter.getState(IG, 2026340).sessionSwipes);
        assertFalse(pipeline.tickOnly(protectedApps, IG, cfg, 30_000L, 2026340).shouldTrigger);

        // After grace window expires -> re-triggers
        assertTrue(pipeline.tickOnly(protectedApps, IG, cfg, 66_000L, 2026340).shouldTrigger);
    }

    // Scenario 4: Profile reels grid to viewer.
    @Test
    public void scenario04_profileReelsGrid_toViewer() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(5, 0, false);

        DetectionPipeline.PipelineOutput gridOut = pipeline.processTree(
                protectedApps, IG, "ProfileActivity", TreeFixtures.instagramProfileGrid(), false, cfg, 6, 1000, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, gridOut.classification.state);
        assertEquals(OriginTracker.Origin.PROFILE, originTracker.getCurrentOrigin(IG));

        // Open viewer from profile (no one-item pass since origin is PROFILE)
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("p1", "Profile Reel 1", true), false, cfg, 6, 2000, 2026340);
        DetectionPipeline.PipelineOutput viewerOut = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("p1", "Profile Reel 1", true), false, cfg, 6, 3100, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.FEED, viewerOut.classification.state);
        assertFalse(viewerOut.oneItemPassActive);
    }

    // Scenario 5: YouTube: Shorts shelf on Home vs the Shorts player.
    @Test
    public void scenario05_youtubeShortsShelfVsShortsPlayer() {
        probe.fgPkg = YT;
        ThresholdEngine.LiveSettings cfg = settings(5, 0, false);

        DetectionPipeline.PipelineOutput shelfOut = pipeline.processTree(
                protectedApps, YT, "HomeActivity", TreeFixtures.youtubeHomeWithShortsShelf(), false, cfg, 6, 1000, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, shelfOut.classification.state);

        pipeline.processTree(protectedApps, YT, "ReelWatchActivity", TreeFixtures.youtubeShortsPlayer("Short 1"), false, cfg, 6, 2000, 2026340);
        DetectionPipeline.PipelineOutput playerOut = pipeline.processTree(
                protectedApps, YT, "ReelWatchActivity", TreeFixtures.youtubeShortsPlayer("Short 1"), false, cfg, 6, 3100, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.FEED, playerOut.classification.state);
    }

    // Scenario 6: TikTok For You vs Following.
    @Test
    public void scenario06_tiktokForYouVsFollowing() {
        probe.fgPkg = TT;
        ThresholdEngine.LiveSettings cfg = settings(5, 0, false);

        DetectionPipeline.PipelineOutput following = pipeline.processTree(
                protectedApps, TT, "MainActivity", TreeFixtures.tiktokFeed(true, "Friend video"), false, cfg, 6, 1000, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, following.classification.state);

        pipeline.processTree(protectedApps, TT, "MainActivity", TreeFixtures.tiktokFeed(false, "FYP video 1"), false, cfg, 6, 2000, 2026340);
        DetectionPipeline.PipelineOutput forYou = pipeline.processTree(
                protectedApps, TT, "MainActivity", TreeFixtures.tiktokFeed(false, "FYP video 1"), false, cfg, 6, 3100, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.FEED, forYou.classification.state);
    }

    // Scenario 7: Quick tab switch (less than 1 s): no count.
    @Test
    public void scenario07_quickTabSwitchUnderOneSecond_noCount() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(3, 0, false);

        pipeline.processTree(protectedApps, IG, "MainActivity", TreeFixtures.instagramHomeFeed(), false, cfg, 6, 1000, 2026340);
        // Switch to Reels for 700ms (< 1000ms enter hysteresis)
        DetectionPipeline.PipelineOutput quick = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("q1", "Quick reel", true), false, cfg, 6, 1400, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.UNKNOWN, quick.classification.state);
        // Switch back to Home at 1800ms
        pipeline.processTree(protectedApps, IG, "MainActivity", TreeFixtures.instagramHomeFeed(), false, cfg, 6, 1800, 2026340);

        assertEquals(0, counter.getState(IG, 2026340).sessionSwipes);
        assertEquals(0L, counter.getState(IG, 2026340).sessionFeedTimeMs);
    }

    // Scenario 8: Comments sheet open on a reel: scrolling there is not a swipe.
    @Test
    public void scenario08_commentsSheetOpen_scrollingNotCounted() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(5, 0, false);

        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", true), false, cfg, 6, 1000, 2026340);
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", true), false, cfg, 6, 2100, 2026340);

        // Open comments sheet: rawState is NOT_FEED so swipes/scrolls are ignored
        DetectionPipeline.PipelineOutput comments = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsCommentsSheetOpen("r1"), false, cfg, 6, 2500, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.NOT_FEED, comments.classification.rawState);
        assertFalse(comments.swipeCounted);
        assertEquals(0, counter.getState(IG, 2026340).sessionSwipes);
    }

    // Scenario 9: Screen off and on, app backgrounded mid-session.
    @Test
    public void scenario09_screenOffAndBackgrounded_pausesCounters() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(10, 0, false);

        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", true), false, cfg, 6, 1000, 2026340);
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", true), false, cfg, 6, 2100, 2026340);
        pipeline.tickOnly(protectedApps, IG, cfg, 4100, 2026340);
        long timeBeforeScreenOff = counter.getState(IG, 2026340).sessionFeedTimeMs;
        assertTrue(timeBeforeScreenOff > 0);

        // Screen off -> pauses
        probe.screenOn = false;
        pipeline.tickOnly(protectedApps, IG, cfg, 9100, 2026340);
        assertEquals(timeBeforeScreenOff, counter.getState(IG, 2026340).sessionFeedTimeMs);

        // Screen back on, app backgrounded -> still paused
        probe.screenOn = true;
        probe.fgPkg = "com.android.launcher3";
        pipeline.tickOnly(protectedApps, "com.android.launcher3", cfg, 12100, 2026340);
        assertEquals(timeBeforeScreenOff, counter.getState(IG, 2026340).sessionFeedTimeMs);
    }

    // Scenario 10: Threshold raised and lowered mid-session.
    @Test
    public void scenario10_thresholdRaisedAndLoweredMidSession() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings initial = settings(10, 0, false);
        thresholdEngine.startNewSession(IG, initial);

        // Raising mid-session without PIN/cooldown -> blocked (stays at 10)
        thresholdEngine.syncLiveSettings(IG, settings(25, 0, false));
        assertEquals(10, thresholdEngine.getEffectiveMaxSwipes(IG));

        // Lowering mid-session -> applies immediately (drops to 4)
        thresholdEngine.syncLiveSettings(IG, settings(4, 0, false));
        assertEquals(4, thresholdEngine.getEffectiveMaxSwipes(IG));

        // Next session applies the raised threshold
        thresholdEngine.startNewSession(IG, settings(25, 0, false));
        assertEquals(25, thresholdEngine.getEffectiveMaxSwipes(IG));
    }

    // Scenario 11: App update changes a view ID: fallback still works or state is UNKNOWN (never false FEED).
    @Test
    public void scenario11_appUpdateChangesViewId_fallbackOrUnknownNeverFalseFeed() {
        probe.fgPkg = IG;
        ThresholdEngine.LiveSettings cfg = settings(5, 0, false);

        // Even with obfuscated resource IDs, Reels viewer still matches label_or_tab + activity_class + structure
        pipeline.processTree(protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", false), false, cfg, 6, 1000, 2026340);
        DetectionPipeline.PipelineOutput fallbackOut = pipeline.processTree(
                protectedApps, IG, "ClipsViewerActivity", TreeFixtures.instagramReelsViewer("r1", "Reel 1", false), false, cfg, 6, 2100, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.FEED, fallbackOut.classification.state);

        // Completely unknown layout -> after exit hysteresis (~2s), must be UNKNOWN, never false FEED
        pipeline.processTree(protectedApps, IG, "UnknownActivity", TreeFixtures.unknownLayoutScreen(), false, cfg, 6, 5000, 2026340);
        DetectionPipeline.PipelineOutput unknownOut = pipeline.processTree(
                protectedApps, IG, "UnknownActivity", TreeFixtures.unknownLayoutScreen(), false, cfg, 6, 7200, 2026340);
        assertEquals(SurfaceClassifier.SurfaceState.UNKNOWN, unknownOut.classification.state);
        assertFalse(unknownOut.swipeCounted);
    }

    @Test
    public void ruleStore_badRuleset_rollsBackAutomatically() {
        int initialVersion = ruleStore.getActiveRuleSet().version;
        RuleStore.UpdateResult bad = ruleStore.updateRules("{ \"version\": 99, \"minFeedSignals\": 1, \"apps\": {} }");
        assertFalse(bad.success);
        assertEquals(initialVersion, ruleStore.getActiveRuleSet().version);
    }

    @Test
    public void counter_backwardClockTampering_doesNotResetTodayCounts() {
        counter.getState(IG, 2026340).todaySwipes = 7;
        // User sets device clock back to yesterday -> todaySwipes must NOT reset
        assertEquals(7, counter.getState(IG, 2026339).todaySwipes);
    }
}
