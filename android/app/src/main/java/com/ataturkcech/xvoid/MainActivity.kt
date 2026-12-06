package com.ataturkcech.xvoid

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme)
    injectDeepLinkFromExtras(intent)
    super.onCreate(null)
  }

  override fun onNewIntent(intent: Intent?) {
    if (intent != null) {
      injectDeepLinkFromExtras(intent)
      setIntent(intent)
    }
    super.onNewIntent(intent)
  }

  private fun injectDeepLinkFromExtras(intent: Intent?) {
    try {
      if (intent == null) return
      val pkg = intent.getStringExtra("INTERCEPTED_PACKAGE_NAME")
      if (!pkg.isNullOrEmpty() && (intent.data == null || intent.data?.scheme != "void")) {
        val appName = intent.getStringExtra("INTERCEPTED_APP_NAME") ?: "App"
        val isPassExpired = intent.getBooleanExtra("IS_PASS_EXPIRED", false)
        val isAntiScroll = intent.getBooleanExtra("IS_ANTI_SCROLL", false)
        val path = if (isPassExpired) "pass-expired" else if (isAntiScroll) "anti-scroll" else "detox"
        val uri = Uri.parse("void://$path?targetPackageName=${Uri.encode(pkg)}&targetAppName=${Uri.encode(appName)}&ts=${System.currentTimeMillis()}")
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
