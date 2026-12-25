import {execSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

/**
 * Generates/syncs the Capacitor Android project using capacitor.config.ts as the
 * single source of truth. Temporarily emits capacitor.config.json so Capacitor CLI 7
 * runs cleanly even when the workspace uses TypeScript 7 (which omits legacy CommonJS enums).
 */
const rootDir = process.cwd();
const tsConfigPath = path.join(rootDir, 'capacitor.config.ts');
const tsConfigBackupPath = path.join(rootDir, '.capacitor.config.ts.tmp');
const jsonConfigPath = path.join(rootDir, 'capacitor.config.json');
const androidDir = path.join(rootDir, 'android');

const mode = process.argv[2] === 'add' ? 'add' : 'sync';

async function loadTsConfig() {
  const mod = await import(pathToFileURL(tsConfigPath).href);
  return mod.default ?? mod;
}

function applyAndroidThemeDefaults() {
  const valuesDir = path.join(androidDir, 'app', 'src', 'main', 'res', 'values');
  const stylesPath = path.join(valuesDir, 'styles.xml');
  const colorsPath = path.join(valuesDir, 'colors.xml');
  const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

  if (!fs.existsSync(valuesDir)) return;

  // Ensure brand colors exist for status bar & navigation bar
  fs.writeFileSync(
    colorsPath,
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#0c2340</color>
    <color name="colorPrimaryDark">#071526</color>
    <color name="colorAccent">#0d9488</color>
    <color name="ic_launcher_background">#0c2340</color>
    <color name="navy_bar">#0c2340</color>
</resources>
`,
    'utf8',
  );

  // Configure professional navy blue status bar & navigation bar styling
  fs.writeFileSync(
    stylesPath,
    `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">

    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="colorAccent">@color/colorAccent</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:statusBarColor">@color/navy_bar</item>
        <item name="android:navigationBarColor">@color/navy_bar</item>
        <item name="android:windowLightStatusBar" tools:targetApi="23">false</item>
        <item name="android:windowLightNavigationBar" tools:targetApi="27">false</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@color/navy_bar</item>
        <item name="android:statusBarColor">@color/navy_bar</item>
        <item name="android:navigationBarColor">@color/navy_bar</item>
    </style>

</resources>
`,
    'utf8',
  );

  // Lock portrait-friendly windowSoftInputMode so inputs stay visible above the Android keyboard
  if (fs.existsSync(manifestPath)) {
    let manifest = fs.readFileSync(manifestPath, 'utf8');
    if (!manifest.includes('android:windowSoftInputMode')) {
      manifest = manifest.replace(
        'android:launchMode="singleTask"',
        'android:launchMode="singleTask"\n            android:windowSoftInputMode="adjustResize"',
      );
      fs.writeFileSync(manifestPath, manifest, 'utf8');
    }
  }
}

function copyLauncherIcons() {
  const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
  const icon192 = path.join(rootDir, 'public', 'pwa-192x192.png');
  const icon512 = path.join(rootDir, 'public', 'pwa-512x512.png');
  const maskable512 = path.join(rootDir, 'public', 'pwa-maskable-512x512.png');
  if (!fs.existsSync(resDir) || !fs.existsSync(icon192)) return;

  const mipmaps = [
    {dir: 'mipmap-mdpi', src: icon192},
    {dir: 'mipmap-hdpi', src: icon192},
    {dir: 'mipmap-xhdpi', src: icon192},
    {dir: 'mipmap-xxhdpi', src: icon512},
    {dir: 'mipmap-xxxhdpi', src: icon512},
  ];
  for (const m of mipmaps) {
    const targetDir = path.join(resDir, m.dir);
    if (!fs.existsSync(targetDir)) continue;
    fs.copyFileSync(m.src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(fs.existsSync(maskable512) ? maskable512 : m.src, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(fs.existsSync(maskable512) ? maskable512 : m.src, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
}

async function main() {
  const config = await loadTsConfig();
  fs.writeFileSync(jsonConfigPath, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tsConfigPath, tsConfigBackupPath);

  try {
    if (mode === 'add' || !fs.existsSync(androidDir)) {
      if (!fs.existsSync(androidDir)) {
        execSync('npx cap add android', {stdio: 'inherit'});
      }
      applyAndroidThemeDefaults();
      copyLauncherIcons();
    }
    execSync('npx cap sync android', {stdio: 'inherit'});
    applyAndroidThemeDefaults();
    copyLauncherIcons();
  } finally {
    if (fs.existsSync(tsConfigBackupPath)) {
      fs.renameSync(tsConfigBackupPath, tsConfigPath);
    }
    if (fs.existsSync(jsonConfigPath)) {
      fs.unlinkSync(jsonConfigPath);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
