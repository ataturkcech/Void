#import <React/RCTBridgeModule.h>
#import <UserNotifications/UserNotifications.h>

@interface VoidIOSModule : NSObject <RCTBridgeModule, UNUserNotificationCenterDelegate>
@end
