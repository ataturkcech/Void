const { createRunOncePlugin, withDangerousMod, withXcodeProject } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function withVoidNative(config) {
  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const backupDir = path.join(projectRoot, 'android_backup');
      const androidMain = path.join(projectRoot, 'android', 'app', 'src', 'main');
      const javaDir = path.join(androidMain, 'java', 'com', 'voiddetox', 'app');
      const resXmlDir = path.join(androidMain, 'res', 'xml');
      const resValuesDir = path.join(androidMain, 'res', 'values');

      fs.mkdirSync(javaDir, { recursive: true });
      fs.mkdirSync(resXmlDir, { recursive: true });
      fs.mkdirSync(resValuesDir, { recursive: true });

      const javaFiles = [
        'OemCompatibilityHelper.java',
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

  config = withDangerousMod(config, [
    'ios',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const iosRoot = path.join(projectRoot, 'ios');
      const projectName = config.modRequest.projectName || 'Void';
      const targetDir = path.join(iosRoot, projectName);

      if (fs.existsSync(targetDir)) {
        for (const file of ['VoidIOSModule.h', 'VoidIOSModule.m']) {
          const src = path.join(iosRoot, file);
          const dest = path.join(targetDir, file);
          if (fs.existsSync(src)) {
            fs.copyFileSync(src, dest);
          }
        }
      }
      return config;
    },
  ]);

  config = withXcodeProject(config, (config) => {
    const xcodeProject = config.modResults;
    const projectName = config.modRequest.projectName || 'Void';
    const target = xcodeProject.getFirstTarget()?.uuid;
    const groupKey = xcodeProject.findPBXGroupKey({ name: projectName }) || xcodeProject.getFirstProject().firstProject.mainGroup;

    if (target && groupKey) {
      const headerRelPath = `${projectName}/VoidIOSModule.h`;
      const implRelPath = `${projectName}/VoidIOSModule.m`;

      if (!xcodeProject.hasFile(headerRelPath)) {
        xcodeProject.addHeaderFile(headerRelPath, { target }, groupKey);
      }
      if (!xcodeProject.hasFile(implRelPath)) {
        xcodeProject.addSourceFile(implRelPath, { target }, groupKey);
      }
    }
    return config;
  });

  return config;
}

module.exports = createRunOncePlugin(withVoidNative, 'withVoidNative', '1.0.0');
