package com.ataturkcech.xvoid.detection;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * Coordinates Layers 1-5:
 * ForegroundGate -> SurfaceClassifier -> OriginTracker -> FeedSessionCounter -> ThresholdEngine.
 */
public final class DetectionPipeline {

    public static final class PipelineOutput {
        public final ForegroundGate.GateResult gateResult;
        public final SurfaceClassifier.ClassificationResult classification;
        public final boolean oneItemPassActive;
        public final boolean swipeCounted;
        public final ThresholdEngine.TriggerDecision triggerDecision;

        public PipelineOutput(
                ForegroundGate.GateResult gateResult,
                SurfaceClassifier.ClassificationResult classification,
                boolean oneItemPassActive,
                boolean swipeCounted,
                ThresholdEngine.TriggerDecision triggerDecision
        ) {
            this.gateResult = gateResult;
            this.classification = classification;
            this.oneItemPassActive = oneItemPassActive;
            this.swipeCounted = swipeCounted;
            this.triggerDecision = triggerDecision;
        }
    }

    private final ForegroundGate gate;
    private final SurfaceClassifier classifier;
    private final OriginTracker originTracker;
    private final FeedSessionCounter counter;
    private final ThresholdEngine thresholdEngine;
    private final DiagnosticsLogger diagnostics;

    private final Map<String, SurfaceClassifier.SurfaceState> lastLoggedStateByPkg = new HashMap<>();

    public DetectionPipeline(
            ForegroundGate gate,
            SurfaceClassifier classifier,
            OriginTracker originTracker,
            FeedSessionCounter counter,
            ThresholdEngine thresholdEngine,
            DiagnosticsLogger diagnostics
    ) {
        this.gate = gate;
        this.classifier = classifier;
        this.originTracker = originTracker;
        this.counter = counter;
        this.thresholdEngine = thresholdEngine;
        this.diagnostics = diagnostics;
    }

    public SurfaceClassifier getClassifier() { return classifier; }
    public OriginTracker getOriginTracker() { return originTracker; }
    public FeedSessionCounter getCounter() { return counter; }
    public ThresholdEngine getThresholdEngine() { return thresholdEngine; }
    public DiagnosticsLogger getDiagnostics() { return diagnostics; }

    public synchronized void onAppTransition(String fromPkg, String toPkg, boolean fromNotificationShade) {
        if (fromPkg != null && !fromPkg.isEmpty() && !fromPkg.equals(toPkg)) {
            counter.pausePackage(fromPkg);
            classifier.resetPackage(fromPkg);
        }
        originTracker.onAppTransition(fromPkg, toPkg, fromNotificationShade);
    }

    public synchronized PipelineOutput processTree(
            Set<String> protectedPackages,
            String fallbackWindowPkg,
            String activityClass,
            NodeSnapshot root,
            boolean imeOpen,
            ThresholdEngine.LiveSettings liveSettings,
            int maxPassesPerHour,
            long nowElapsedMs,
            int currentDayOrdinal
    ) {
        return processTree(protectedPackages, fallbackWindowPkg, activityClass, root, imeOpen, liveSettings, maxPassesPerHour, nowElapsedMs, currentDayOrdinal, -1);
    }

    public synchronized PipelineOutput processTree(
            Set<String> protectedPackages,
            String fallbackWindowPkg,
            String activityClass,
            NodeSnapshot root,
            boolean imeOpen,
            ThresholdEngine.LiveSettings liveSettings,
            int maxPassesPerHour,
            long nowElapsedMs,
            int currentDayOrdinal,
            int pagerIndex
    ) {
        ForegroundGate.GateResult gateResult = gate.evaluate(protectedPackages, nowElapsedMs, fallbackWindowPkg);
        if (!gateResult.allowed) {
            if (!gateResult.foregroundPackage.isEmpty()) {
                counter.pausePackage(gateResult.foregroundPackage);
            }
            if (!gateResult.usageStatsGranted) {
                diagnostics.logWatchdogEvent("usage_stats_revoked", gateResult.blockReason, nowElapsedMs);
            }
            return new PipelineOutput(
                    gateResult,
                    new SurfaceClassifier.ClassificationResult(SurfaceClassifier.SurfaceState.UNKNOWN, SurfaceClassifier.SurfaceState.UNKNOWN, null, "", gateResult.blockReason),
                    false,
                    false,
                    new ThresholdEngine.TriggerDecision(false, "", 0, 0L)
            );
        }

        String pkg = gateResult.foregroundPackage;
        SurfaceClassifier.SurfaceState prevState = lastLoggedStateByPkg.getOrDefault(pkg, SurfaceClassifier.SurfaceState.UNKNOWN);

        SurfaceClassifier.ClassificationResult cls = classifier.classify(pkg, activityClass, root, imeOpen, nowElapsedMs);
        if (pagerIndex >= 0 && cls.state == SurfaceClassifier.SurfaceState.FEED && cls.rawState == SurfaceClassifier.SurfaceState.FEED) {
            String augmentedSig = cls.activeItemSignature + "|idx:" + pagerIndex;
            cls = new SurfaceClassifier.ClassificationResult(cls.state, cls.rawState, cls.matchedSignals, augmentedSig, cls.reason);
        }

        if (cls.state != prevState) {
            lastLoggedStateByPkg.put(pkg, cls.state);
            diagnostics.logTransition(pkg, prevState, cls.state, cls.matchedSignals, cls.reason, nowElapsedMs);
            if (cls.state == SurfaceClassifier.SurfaceState.UNKNOWN) {
                diagnostics.logUnknownStructure(pkg, activityClass, root, nowElapsedMs);
            }
        }

        if (cls.state == SurfaceClassifier.SurfaceState.NOT_FEED || cls.rawState == SurfaceClassifier.SurfaceState.NOT_FEED) {
            OriginTracker.Origin inferred = OriginTracker.inferOriginFromSurface(root, activityClass);
            originTracker.onNonFeedSurface(pkg, inferred);
        } else if (cls.state == SurfaceClassifier.SurfaceState.FEED && prevState != SurfaceClassifier.SurfaceState.FEED) {
            originTracker.onEnterFeed(pkg, cls.activeItemSignature, maxPassesPerHour, nowElapsedMs);
        }

        if (cls.state == SurfaceClassifier.SurfaceState.FEED && cls.rawState == SurfaceClassifier.SurfaceState.FEED) {
            originTracker.onFeedItemChanged(pkg, cls.activeItemSignature);
        }

        boolean inPass = originTracker.isOneItemPassActive(pkg);

        counter.tick(pkg, true, cls.state, inPass, nowElapsedMs, currentDayOrdinal);
        if (inPass && cls.state == SurfaceClassifier.SurfaceState.FEED && cls.rawState == SurfaceClassifier.SurfaceState.FEED) {
            counter.recordBaselineItem(pkg, cls.activeItemSignature, currentDayOrdinal);
        }
        boolean swipeCounted = counter.onItemObserved(pkg, true, cls, inPass, currentDayOrdinal);

        FeedSessionCounter.PackageCounterState st = counter.getState(pkg, currentDayOrdinal);
        boolean feedActive = cls.state == SurfaceClassifier.SurfaceState.FEED && !inPass;
        boolean unknownFallback = counter.isUnknownFallbackTriggered(pkg, currentDayOrdinal);

        ThresholdEngine.TriggerDecision decision = thresholdEngine.evaluate(
                pkg,
                liveSettings,
                st,
                feedActive || unknownFallback,
                unknownFallback,
                nowElapsedMs
        );

        return new PipelineOutput(gateResult, cls, inPass, swipeCounted, decision);
    }

    public synchronized ThresholdEngine.TriggerDecision tickOnly(
            Set<String> protectedPackages,
            String fallbackWindowPkg,
            ThresholdEngine.LiveSettings liveSettings,
            long nowElapsedMs,
            int currentDayOrdinal
    ) {
        ForegroundGate.GateResult gateResult = gate.evaluate(protectedPackages, nowElapsedMs, fallbackWindowPkg);
        if (!gateResult.allowed) {
            if (!gateResult.foregroundPackage.isEmpty()) {
                counter.pausePackage(gateResult.foregroundPackage);
            }
            return new ThresholdEngine.TriggerDecision(false, "", 0, 0L);
        }

        String pkg = gateResult.foregroundPackage;
        SurfaceClassifier.SurfaceState state = lastLoggedStateByPkg.getOrDefault(pkg, SurfaceClassifier.SurfaceState.UNKNOWN);
        boolean inPass = originTracker.isOneItemPassActive(pkg);

        counter.tick(pkg, true, state, inPass, nowElapsedMs, currentDayOrdinal);
        FeedSessionCounter.PackageCounterState st = counter.getState(pkg, currentDayOrdinal);
        boolean feedActive = state == SurfaceClassifier.SurfaceState.FEED && !inPass;
        boolean unknownFallback = counter.isUnknownFallbackTriggered(pkg, currentDayOrdinal);

        return thresholdEngine.evaluate(pkg, liveSettings, st, feedActive || unknownFallback, unknownFallback, nowElapsedMs);
    }
}
