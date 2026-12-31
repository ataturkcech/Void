package com.voiddetox.app

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.bridge.Arguments
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.modules.core.DeviceEventManagerModule

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme)
    injectDeepLinkFromExtras(intent)
    if (!intent?.getStringExtra("INTERCEPTED_PACKAGE_NAME").isNullOrEmpty()) {
      overridePendingTransition(0, 0)
    }
    super.onCreate(null)
  }

  override fun onNewIntent(intent: Intent?) {
    if (intent != null) {
      injectDeepLinkFromExtras(intent)
      setIntent(intent)
      if (!intent.getStringExtra("INTERCEPTED_PACKAGE_NAME").isNullOrEmpty()) {
        overridePendingTransition(0, 0)
        emitInterventionIntent(intent)
      }
    }
    super.onNewIntent(intent)
  }

  private fun emitInterventionIntent(intent: Intent) {
    try {
      val reactContext = reactHost?.currentReactContext ?: return
      val pkg = intent.getStringExtra("INTERCEPTED_PACKAGE_NAME") ?: return
      val appName = intent.getStringExtra("INTERCEPTED_APP_NAME") ?: "App"
      val isPassExpired = intent.getBooleanExtra("IS_PASS_EXPIRED", false)
      val isAntiScroll = intent.getBooleanExtra("IS_ANTI_SCROLL", false)
      val scrollCount = intent.getIntExtra("SCROLL_COUNT", 0)
      val initialStep = intent.getStringExtra("INITIAL_STEP")
      val route = when {
        isPassExpired -> "pass-expired"
        isAntiScroll -> "anti-scroll"
        else -> "detox"
      }

      val payload = Arguments.createMap().apply {
        putString("route", route)
        putString("targetPackageName", pkg)
        putString("targetAppName", appName)
        putBoolean("isPassExpired", isPassExpired)
        putBoolean("isAntiScroll", isAntiScroll)
        if (scrollCount > 0) putInt("scrollCount", scrollCount)
        if (!initialStep.isNullOrEmpty()) putString("initialStep", initialStep)
      }

      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("VoidInterventionIntent", payload)
    } catch (_: Throwable) {}
  }

  private fun injectDeepLinkFromExtras(intent: Intent?) {
    try {
      if (intent == null) return
      val pkg = intent.getStringExtra("INTERCEPTED_PACKAGE_NAME")
      if (!pkg.isNullOrEmpty() && (intent.data == null || intent.data?.scheme != "void")) {
        val appName = intent.getStringExtra("INTERCEPTED_APP_NAME") ?: "App"
        val isPassExpired = intent.getBooleanExtra("IS_PASS_EXPIRED", false)
        val isAntiScroll = intent.getBooleanExtra("IS_ANTI_SCROLL", false)
        val initialStep = intent.getStringExtra("INITIAL_STEP")
        val path = if (isPassExpired) "pass-expired" else if (isAntiScroll) "anti-scroll" else "detox"
        val stepParam = if (!initialStep.isNullOrEmpty()) "&initialStep=${Uri.encode(initialStep)}" else ""
        val uri = Uri.parse("void://$path?targetPackageName=${Uri.encode(pkg)}&targetAppName=${Uri.encode(appName)}&ts=${System.currentTimeMillis()}$stepParam")
        intent.data = uri
        intent.action = Intent.ACTION_VIEW
      }
    } catch (_: Throwable) {}
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
