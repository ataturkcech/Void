#import "VoidIOSModule.h"
#import <UIKit/UIKit.h>
#import <UserNotifications/UserNotifications.h>
#import <React/RCTLog.h>

static NSString *const kVoidPrefsSuite = @"VoidIOSPrefs";
static NSString *const kKeyProtectedApps = @"protected_apps";
static NSString *const kKeyDetoxEnabled = @"detox_enabled";
static NSString *const kKeyStrictMode = @"strict_mode";
static NSString *const kKeyAntiScrollExpiryPrefix = @"anti_scroll_expiry_";

@implementation VoidIOSModule

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup
{
    return YES;
}

- (instancetype)init
{
    self = [super init];
    if (self) {
        [UNUserNotificationCenter currentNotificationCenter].delegate = self;
    }
    return self;
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
       willPresentNotification:(UNNotification *)notification
         withCompletionHandler:(void (^)(UNNotificationPresentationOptions options))completionHandler
{
    if (@available(iOS 14.0, *)) {
        completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionSound);
    } else {
        completionHandler(UNNotificationPresentationOptionAlert | UNNotificationPresentationOptionSound);
    }
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
didReceiveNotificationResponse:(UNNotificationResponse *)response
         withCompletionHandler:(void (^)(void))completionHandler
{
    NSString *urlStr = response.notification.request.content.userInfo[@"url"];
    if ([urlStr isKindOfClass:[NSString class]] && [urlStr length] > 0) {
        NSURL *url = [NSURL URLWithString:urlStr];
        if (url) {
            dispatch_async(dispatch_get_main_queue(), ^{
                [[UIApplication sharedApplication] openURL:url options:@{} completionHandler:nil];
            });
        }
    }
    completionHandler();
}

- (NSUserDefaults *)voidDefaults
{
    NSUserDefaults *defaults = [[NSUserDefaults alloc] initWithSuiteName:kVoidPrefsSuite];
    return defaults ?: [NSUserDefaults standardUserDefaults];
}

RCT_EXPORT_METHOD(hasScreenTimePermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    // Shortcuts + Time-Countdown flow requires no special Apple Screen Time entitlement
    resolve(@(YES));
}

RCT_EXPORT_METHOD(requestScreenTimeAuthorization:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    // Request notification permission so anti-scroll countdown check-ins can fire
    [self requestNotificationPermission:resolve rejecter:reject];
}

RCT_EXPORT_METHOD(syncProtectedApps:(NSArray *)appsArray)
{
    NSUserDefaults *defaults = [self voidDefaults];
    [defaults setObject:(appsArray ?: @[]) forKey:kKeyProtectedApps];
    [defaults synchronize];
    RCTLogInfo(@"[VoidIOSModule] Syncing %lu protected apps on iOS", (unsigned long)[appsArray count]);
}

RCT_EXPORT_METHOD(syncStrictMode:(BOOL)enabled)
{
    NSUserDefaults *defaults = [self voidDefaults];
    [defaults setBool:enabled forKey:kKeyStrictMode];
    [defaults synchronize];
    RCTLogInfo(@"[VoidIOSModule] Syncing strict mode (%d) on iOS", enabled);
}

RCT_EXPORT_METHOD(syncFocusSchedule:(NSDictionary *)schedule)
{
    if (schedule) {
        NSUserDefaults *defaults = [self voidDefaults];
        [defaults setObject:schedule forKey:@"focus_schedule"];
        [defaults synchronize];
    }
    RCTLogInfo(@"[VoidIOSModule] Syncing focus schedule on iOS");
}

RCT_EXPORT_METHOD(syncAntiScrollSettings:(NSDictionary *)settings)
{
    if (settings) {
        NSUserDefaults *defaults = [self voidDefaults];
        [defaults setObject:settings forKey:@"anti_scroll_settings"];
        [defaults synchronize];
    }
    RCTLogInfo(@"[VoidIOSModule] Syncing anti-scroll settings on iOS");
}

RCT_EXPORT_METHOD(syncDetoxEnabled:(BOOL)enabled)
{
    NSUserDefaults *defaults = [self voidDefaults];
    [defaults setBool:enabled forKey:kKeyDetoxEnabled];
    [defaults synchronize];
    RCTLogInfo(@"[VoidIOSModule] Syncing detox enabled (%d) on iOS", enabled);
}

RCT_EXPORT_METHOD(scheduleAntiScrollCountdown:(NSString *)appId
                  appName:(NSString *)appName
                  seconds:(double)seconds
                  intention:(NSString *)intention
                  message:(NSString *)message
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
    if (!appId || [appId length] == 0) {
        resolve(@(NO));
        return;
    }

    double clampedSeconds = MAX(5.0, seconds);
    NSTimeInterval expiryMs = ([[NSDate date] timeIntervalSince1970] + clampedSeconds) * 1000.0;
    NSString *expiryKey = [kKeyAntiScrollExpiryPrefix stringByAppendingString:appId];
    NSUserDefaults *defaults = [self voidDefaults];
    [defaults setDouble:expiryMs forKey:expiryKey];
    [defaults synchronize];

    UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
    NSString *identifier = [@"void-antiscroll-" stringByAppendingString:appId];
    [center removePendingNotificationRequestsWithIdentifiers:@[identifier]];

    UNMutableNotificationContent *content = [[UNMutableNotificationContent alloc] init];
    NSString *displayApp = (appName && [appName length] > 0) ? appName : @"App";
    content.title = [NSString stringWithFormat:@"Void · %@", displayApp];
    content.body = (message && [message length] > 0) ? message : @"Did you do what you came for, or did the feed trap you?";
    content.sound = [UNNotificationSound defaultSound];

    NSString *encodedApp = [appId stringByAddingPercentEncodingWithAllowedCharacters:[NSCharacterSet URLQueryAllowedCharacterSet]] ?: appId;
    NSString *encodedName = [displayApp stringByAddingPercentEncodingWithAllowedCharacters:[NSCharacterSet URLQueryAllowedCharacterSet]] ?: displayApp;
    NSString *deepLink = [NSString stringWithFormat:@"void://anti-scroll?targetPackageName=%@&targetAppName=%@", encodedApp, encodedName];
    content.userInfo = @{ @"url": deepLink, @"targetPackageName": appId };

    if (@available(iOS 15.0, *)) {
        content.interruptionLevel = UNNotificationInterruptionLevelTimeSensitive;
    }

    UNTimeIntervalNotificationTrigger *trigger = [UNTimeIntervalNotificationTrigger triggerWithTimeInterval:clampedSeconds repeats:NO];
    UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:identifier content:content trigger:trigger];

    [center addNotificationRequest:request withCompletionHandler:^(NSError * _Nullable error) {
        if (error) {
            RCTLogWarn(@"[VoidIOSModule] Failed to schedule anti-scroll countdown: %@", error.localizedDescription);
            resolve(@(NO));
        } else {
            resolve(@(YES));
        }
    }];
}

RCT_EXPORT_METHOD(cancelAntiScrollCountdown:(NSString *)appId)
{
    if (!appId || [appId length] == 0) return;
    NSString *identifier = [@"void-antiscroll-" stringByAppendingString:appId];
    [[UNUserNotificationCenter currentNotificationCenter] removePendingNotificationRequestsWithIdentifiers:@[identifier]];

    NSString *expiryKey = [kKeyAntiScrollExpiryPrefix stringByAppendingString:appId];
    NSUserDefaults *defaults = [self voidDefaults];
    [defaults removeObjectForKey:expiryKey];
    [defaults synchronize];
}

RCT_EXPORT_METHOD(isAntiScrollExpired:(NSString *)appId resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    if (!appId || [appId length] == 0) {
        resolve(@(NO));
        return;
    }
    NSString *expiryKey = [kKeyAntiScrollExpiryPrefix stringByAppendingString:appId];
    NSUserDefaults *defaults = [self voidDefaults];
    double expiryMs = [defaults doubleForKey:expiryKey];
    if (expiryMs <= 0.0) {
        resolve(@(NO));
        return;
    }
    double nowMs = [[NSDate date] timeIntervalSince1970] * 1000.0;
    resolve(@(nowMs >= expiryMs));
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
    // iOS third-party sandboxed apps cannot directly minimize via API;
    // Void transitions back to its main calm dashboard.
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
    [[UNUserNotificationCenter currentNotificationCenter] getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings * _Nonnull settings) {
        BOOL granted = settings.authorizationStatus == UNAuthorizationStatusAuthorized
                    || settings.authorizationStatus == UNAuthorizationStatusProvisional;
        resolve(@(granted));
    }];
}

RCT_EXPORT_METHOD(requestNotificationPermission:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
{
    UNAuthorizationOptions options = UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge;
    [[UNUserNotificationCenter currentNotificationCenter] requestAuthorizationWithOptions:options completionHandler:^(BOOL granted, NSError * _Nullable error) {
        resolve(@(granted));
    }];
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