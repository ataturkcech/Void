const fs = require('fs');
const path = require('path');

const filesToPatch = [
  path.join(__dirname, '..', 'node_modules', 'react-native-worklets', 'android', 'build.gradle.kts'),
  path.join(__dirname, '..', 'node_modules', 'react-native-reanimated', 'android', 'build.gradle.kts'),
];

for (const file of filesToPatch) {
  if (fs.existsSync(file)) {
    let content = fs.readFileSync(file, 'utf8');
    let changed = false;

    // Comment out id("com.diffplug.spotless") ...
    if (content.includes('id("com.diffplug.spotless")') && !content.includes('// id("com.diffplug.spotless")')) {
      content = content.replace(
        /id\("com\.diffplug\.spotless"\)[^\n]*/g,
        '// id("com.diffplug.spotless") [disabled by void patch]'
      );
      changed = true;
    }

    // Comment out spotless block completely without leaving stray braces
    if (content.includes('spotless {')) {
      content = content.replace(
        /if\s*\(\s*project\s*==\s*rootProject\s*\)\s*\{[\s\S]*?spotless\s*\{[\s\S]*?\}\s*\}\s*\}/g,
        '// spotless block disabled by void patch'
      );
      changed = true;
    }

    // Remove any leftover stray brace from earlier replacement
    if (content.includes('// spotless block disabled by void patch\r\n}') || content.includes('// spotless block disabled by void patch\n}')) {
      content = content.replace(/\/\/\s*spotless block disabled by void patch[\r\n]+\}/g, '// spotless block disabled by void patch');
      changed = true;
    }

    if (changed) {
      fs.writeFileSync(file, content, 'utf8');
      console.log(`[patch-worklets-spotless] Successfully patched ${path.basename(path.dirname(path.dirname(file)))} build.gradle.kts`);
    } else {
      console.log(`[patch-worklets-spotless] Verified ${path.basename(path.dirname(path.dirname(file)))} build.gradle.kts`);
    }
  }
}
