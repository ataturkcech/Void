# Void — Mindful App Detox & Anti-Scroll

Digital detox & anti-scroll intervention app built with Expo + native Android/iOS bridges.

---

## Download & Install

### Android (All Devices)
1. Go to the **[Releases](https://github.com/ataturkcech/Void/releases)** page and download **`Void-v2.1.0-android.apk`**.
2. Open the downloaded `.apk` file on your phone and allow **Install unknown apps** if prompted.
3. Open **Void**, select the apps you want to guard (`+` on Home), and grant the required permissions:
   - **Usage Access**
   - **Display Over Other Apps**
   - **Accessibility Service** (*Void Detox Engine*)

---

### Android Setup by Brand (Important)

#### Stock Android / Pixel (Android 13, 14, 15+)
If Android blocks the Accessibility toggle with **"Restricted setting"**:
1. Open **Settings → Apps → Void** (or tap **Open App Info** in Void).
2. Tap the **⋮ (3-dot menu)** in the top-right corner → **Allow restricted settings**.
3. Go back to **Settings → Accessibility → Downloaded apps → Void Detox Engine** and turn it **ON**.

#### Samsung (One UI)
1. Complete the 3 core permissions above.
2. In Void → **Settings → System & Access → Battery & autostart**, set battery to **Unrestricted** (and make sure Void is not in *Device Care → Battery → Sleeping apps*).

#### Xiaomi / Redmi / POCO (MIUI / HyperOS) — *Required 4 Extra Steps*
Xiaomi blocks background apps by default unless all 4 are enabled:
1. **Autostart**: Void → **Settings → System & Access → Battery & autostart** → Turn **ON** for Void.
2. **Background Pop-up Windows** *(Critical)*: Void → **Settings → System & Access → Background pop-up windows** → Set **"Display pop-up windows while running in the background"** to **Always allow**.
3. **Battery Saver**: App Info → **Battery saver** → **No restrictions**.
4. **Lock in Recents**: Open Recent Apps, long-press Void, and tap the **Lock** icon so HyperOS/MIUI doesn't swipe-kill it.

#### Oppo / Realme / OnePlus (ColorOS / OxygenOS)
1. Void → **Settings → System & Access → Battery & autostart** → Enable **Auto-launch** and **Allow background activity**.
2. Lock Void in Recent Apps if the system kills it in the background.

#### Vivo / iQOO / Huawei / Honor
1. Void → **Settings → System & Access → Battery & autostart** → Set Void to **Allow background power consumption** / **Manage manually** (enable Auto-launch, Secondary launch, Run in background).

---

### iPhone (iOS) — Free Setup via SideStore (No Paid Apple Account Needed)
Because Apple does not allow direct APK-style installs on iOS, iPhone users build and install for **$0** using a Mac + **SideStore**:

1. **Build `Void.ipa` on Mac**:
   ```bash
   git clone https://github.com/ataturkcech/Void.git
   cd Void
   npm install
   npx expo prebuild --platform ios
   xcodebuild -workspace ios/*.xcworkspace \
     -scheme Void \
     -configuration Release \
     -sdk iphoneos \
     -derivedDataPath ios/build \
     CODE_SIGNING_ALLOWED=NO \
     CODE_SIGNING_REQUIRED=NO \
     CODE_SIGN_IDENTITY=""
   mkdir -p Payload
   cp -R ios/build/Build/Products/Release-iphoneos/Void.app Payload/
   zip -r Void.ipa Payload
   rm -rf Payload
   ```
2. **Install via SideStore**:
   - On iPhone: **Settings → Privacy & Security → Developer Mode → ON**.
   - Follow https://sidestore.io once with a USB cable to install **SideStore** + **StosVPN** using a free Apple ID.
   - Open **SideStore → My Apps → `+`** and select **`Void.ipa`**.
   - Trust the developer in **Settings → General → VPN & Device Management**.
3. **Auto-Refresh Every 7 Days (No Mac Needed)**:
   - In **Shortcuts → Automation → `+` → Time of Day** (every 3–5 days, **Run Immediately**): add **Connect to StosVPN** → **Refresh All Apps** (SideStore).
4. **Enable Detox & Anti-Scroll on iPhone**:
   - Open **Void** and allow **Notifications** (used for Anti-Scroll countdown check-ins).
   - Select guarded apps on Void's Home screen (`+`).
   - In Apple **Shortcuts → Automation → `+` → App**: pick each guarded app (e.g. **Instagram**), select **Is Opened** + **Run Immediately**, and add action **Open URLs** → `void://detox?targetPackageName=instagram` (or `tiktok`, `youtube`, `twitter`, `reddit`, etc.).
