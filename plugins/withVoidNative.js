const { createRunOncePlugin, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function withVoidNative(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const backupDir = path.join(projectRoot, 'android_backup');
      const androidMain = path.join(projectRoot, 'android', 'app', 'src', 'main');
      const javaDir = path.join(androidMain, 'java', 'com', 'ataturkcech', 'xvoid');
      const resXmlDir = path.join(androidMain, 'res', 'xml');
      const resValuesDir = path.join(androidMain, 'res', 'values');

      fs.mkdirSync(javaDir, { recursive: true });
      fs.mkdirSync(resXmlDir, { recursive: true });
      fs.mkdirSync(resValuesDir, { recursive: true });

      const javaFiles = [
        'VoidAccessibilityService.java',
        'VoidNativeModule.java',
        'VoidNativePackage.java',
        'VoidForegroundService.java',
        'BootReceiver.java',
        'MainApplication.kt',
      ];
      for (const file of javaFiles) {
        const src = path.join(backupDir, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(javaDir, file));
        }
      }

      const xmlSrc = path.join(backupDir, 'accessibility_service_config.xml');
      if (fs.existsSync(xmlSrc)) {
        fs.copyFileSync(xmlSrc, path.join(resXmlDir, 'accessibility_service_config.xml'));
      }

      const stringsSrc = path.join(backupDir, 'strings.xml');
      if (fs.existsSync(stringsSrc)) {
        fs.copyFileSync(stringsSrc, path.join(resValuesDir, 'strings.xml'));
      }

      const manifestSrc = path.join(backupDir, 'AndroidManifest.xml');
      if (fs.existsSync(manifestSrc)) {
        fs.copyFileSync(manifestSrc, path.join(androidMain, 'AndroidManifest.xml'));
      }

      const settingsGradle = path.join(projectRoot, 'android', 'settings.gradle');
      if (fs.existsSync(settingsGradle)) {
        let content = fs.readFileSync(settingsGradle, 'utf8');
        if (!content.includes('gradlePluginPortal()')) {
          content = content.replace(
            'pluginManagement {',
            'pluginManagement {\n  repositories {\n    google()\n    mavenCentral()\n    gradlePluginPortal()\n  }'
          );
          fs.writeFileSync(settingsGradle, content, 'utf8');
        }
      }

      // Ensure spotless patch runs
      try {
        const patchScript = path.join(projectRoot, 'scripts', 'patch-worklets-spotless.js');
        if (fs.existsSync(patchScript)) {
          require(patchScript);
        }
      } catch {}

      return config;
    },
  ]);
}

module.exports = createRunOncePlugin(withVoidNative, 'withVoidNative', '1.0.0');
