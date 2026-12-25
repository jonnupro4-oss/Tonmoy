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
const distIndexPath = path.join(rootDir, 'dist', 'index.html');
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
  const launcherBgPath = path.join(valuesDir, 'ic_launcher_background.xml');
  const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

  if (!fs.existsSync(valuesDir)) {
    console.warn('[cap-android] values directory not found, skipping theme defaults');
    return;
  }

  // Brand colors — keep ic_launcher_background solely in ic_launcher_background.xml to prevent AAPT2 duplicate resource errors
  fs.writeFileSync(
    colorsPath,
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#0c2340</color>
    <color name="colorPrimaryDark">#071526</color>
    <color name="colorAccent">#0d9488</color>
    <color name="navy_bar">#0c2340</color>
</resources>
`,
    'utf8',
  );

  // Adaptive launcher background color (replaces Capacitor template default #FFFFFF)
  fs.writeFileSync(
    launcherBgPath,
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0c2340</color>
</resources>
`,
    'utf8',
  );

  // Configure navy blue status bar & navigation bar styling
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

  // Ensure keyboard resize mode keeps mobile form inputs visible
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

  console.log('[cap-android] Applied navy status/navigation bar theme and unique color resources.');
}

function copyLauncherIcons() {
  const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
  const icon192 = path.join(rootDir, 'public', 'pwa-192x192.png');
  const icon512 = path.join(rootDir, 'public', 'pwa-512x512.png');
  const maskable512 = path.join(rootDir, 'public', 'pwa-maskable-512x512.png');
  if (!fs.existsSync(resDir) || !fs.existsSync(icon192)) {
    console.warn('[cap-android] Launcher icons missing; skipping icon copy.');
    return;
  }

  const mipmaps = [
    {dir: 'mipmap-mdpi', src: icon192},
    {dir: 'mipmap-hdpi', src: icon192},
    {dir: 'mipmap-xhdpi', src: icon192},
    {dir: 'mipmap-xxhdpi', src: icon512},
    {dir: 'mipmap-xxxhdpi', src: icon512},
  ];
  let copied = 0;
  for (const m of mipmaps) {
    const targetDir = path.join(resDir, m.dir);
    if (!fs.existsSync(targetDir)) continue;
    fs.copyFileSync(m.src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(fs.existsSync(maskable512) ? maskable512 : m.src, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(fs.existsSync(maskable512) ? maskable512 : m.src, path.join(targetDir, 'ic_launcher_foreground.png'));
    copied += 1;
  }
  console.log(`[cap-android] Synced launcher icons across ${copied} mipmap densities.`);
}

async function main() {
  console.log(`[cap-android] Mode: ${mode} | Node: ${process.version}`);

  if (!fs.existsSync(distIndexPath)) {
    throw new Error('dist/index.html not found. Run "npm run build" before syncing Capacitor.');
  }

  const config = await loadTsConfig();
  console.log(`[cap-android] Config loaded: appId=${config.appId}, appName="${config.appName}", webDir="${config.webDir}"`);

  fs.writeFileSync(jsonConfigPath, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tsConfigPath, tsConfigBackupPath);

  try {
    if (mode === 'add' || !fs.existsSync(androidDir)) {
      if (!fs.existsSync(androidDir)) {
        console.log('[cap-android] Generating android/ project...');
        execSync('npx cap add android', {stdio: 'inherit'});
      }
      applyAndroidThemeDefaults();
      copyLauncherIcons();
    }
    console.log('[cap-android] Running npx cap sync android...');
    execSync('npx cap sync android', {stdio: 'inherit'});
    applyAndroidThemeDefaults();
    copyLauncherIcons();
    console.log('[cap-android] Sync completed successfully.');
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
  console.error('[cap-android] ERROR:', err);
  process.exit(1);
});
