param([ValidateSet("fixture","test","unsigned")] [string]$Mode = "test")
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$tools = Join-Path $env:ANDROID_HOME 'build-tools/37.0.0'
$jar = Join-Path $env:ANDROID_HOME 'platforms/android-37.0/android.jar'
$root = Join-Path $PSScriptRoot '../dist'
$out = Join-Path $root "alpha-$Mode"
$package = if ($Mode -eq "unsigned") { "com.otofy.mobile" } else { "com.otofy.alpha.test" }
$version = if ($Mode -eq "fixture") { 1 } else { 2 }
$script = if ($Mode -eq "fixture") { "fixture.js" } else { "snapshot.js" }
New-Item -ItemType Directory -Force "$out/assets","$out/java" | Out-Null
Copy-Item "$PSScriptRoot/$script" "$out/assets/snapshot.js" -Force
@"
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$package" android:versionCode="$version" android:versionName="bridge.$version">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="37"/>
  <application android:allowBackup="false" android:label="Otofy Export" android:theme="@android:style/Theme.Material.Light.NoActionBar">
    <activity android:name="com.otofy.bridge.ExportActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity>
  </application>
</manifest>
"@ | Set-Content "$out/AndroidManifest.xml" -Encoding utf8
& "$tools/aapt2.exe" link -I $jar --manifest "$out/AndroidManifest.xml" -A "$out/assets" -o "$out/base.apk"
& javac --release 11 -encoding UTF-8 -classpath $jar -d "$out/java" "$PSScriptRoot/ExportActivity.java"
& jar cf "$out/classes.jar" -C "$out/java" .
& "$tools/d8.bat" --min-api 26 --lib $jar --output $out "$out/classes.jar"
& jar uf "$out/base.apk" -C $out classes.dex
& "$tools/zipalign.exe" -f 4 "$out/base.apk" "$root/alpha-$Mode.apk"
if ($Mode -ne "unsigned") {
  $key = "$root/alpha-test.jks"
  if (!(Test-Path -LiteralPath $key)) {
    & keytool -genkeypair -keystore $key -alias test -storepass android -keypass android -keyalg RSA -validity 365 -dname "CN=Otofy Test"
  }
  & "$tools/apksigner.bat" sign --ks $key --ks-pass pass:android "$root/alpha-$Mode.apk"
}
