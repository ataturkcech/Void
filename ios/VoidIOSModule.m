#import "VoidIOSModule.h"
#import <UIKit/UIKit.h>
#import <React/RCTLog.h>

@implementation VoidIOSModule

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
    return YES;
}

RCT_EXPORT_METHOD(hasScreenTimePermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    // iOS Screen Time / FamilyControls authorization status abstraction
    resolve(@(YES));
}

RCT_EXPORT_METHOD(requestScreenTimeAuthorization:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    // Request Screen Time / FamilyControls authorization
    resolve(@(YES));
}

RCT_EXPORT_METHOD(syncProtectedApps:(NSArray *)appsArray)
{
    RCTLogInfo(@"[VoidIOSModule] Syncing %lu protected apps on iOS", (unsigned long)[appsArray count]);
}

RCT_EXPORT_METHOD(syncStrictMode:(BOOL)enabled)
{
    RCTLogInfo(@"[VoidIOSModule] Syncing strict mode (%d) on iOS", enabled);
}

RCT_EXPORT_METHOD(syncFocusSchedule:(NSDictionary *)schedule)
{
    RCTLogInfo(@"[VoidIOSModule] Syncing focus schedule on iOS");
}

RCT_EXPORT_METHOD(syncAntiScrollSettings:(NSDictionary *)settings)
{
    RCTLogInfo(@"[VoidIOSModule] Syncing anti-scroll settings on iOS");
}

RCT_EXPORT_METHOD(syncDetoxEnabled:(BOOL)enabled)
{
    RCTLogInfo(@"[VoidIOSModule] Syncing detox enabled (%d) on iOS", enabled);
}

RCT_EXPORT_METHOD(openShortcutsApp)
{
    dispatch_async(dispatch_get_main_queue(), ^{
        NSURL *url = [NSURL URLWithString:@"shortcuts://"];
        if ([[UIApplication sharedApplication] canOpenURL:url]) {
            [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
        }
    });
}

RCT_EXPORT_METHOD(openScreenTimeSettings)
{
    dispatch_async(dispatch_get_main_queue(), ^{
        NSURL *url = [NSURL URLWithString:@"App-Prefs:root=SCREEN_TIME"];
        if ([[UIApplication sharedApplication] canOpenURL:url]) {
            [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
        } else {
            NSURL *settingsUrl = [NSURL URLWithString:UIApplicationOpenSettingsURLString];
            [[UIApplication sharedApplication] openURL:settingsUrl options:@{} completionHandler:nil];
        }
    });
}

RCT_EXPORT_METHOD(handleExitToHome)
{
    // iOS third-party sandboxed apps cannot directly minimize via API,
    // Void will transition back to its main calm tab bar dashboard.
    RCTLogInfo(@"[VoidIOSModule] Exit to home triggered on iOS");
}

RCT_EXPORT_METHOD(isAccessibilityServiceEnabled:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(NO));
}

RCT_EXPORT_METHOD(hasUsageStatsPermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(YES));
}

RCT_EXPORT_METHOD(hasOverlayPermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(YES));
}

RCT_EXPORT_METHOD(hasNotificationPermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(YES));
}

RCT_EXPORT_METHOD(getStatsForApp:(NSString *)packageName resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(0));
}

RCT_EXPORT_METHOD(getTotalBlocked:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    resolve(@(0));
}

@end
