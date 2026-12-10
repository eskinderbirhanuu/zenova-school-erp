/**
 * Re-applies release signing to android/app/build.gradle after `expo prebuild`
 * (which regenerates it without). Run from mobile-app/: node scripts/apply-signing.js
 */
const fs = require("fs")
const path = require("path")

const gradlePath = path.join(__dirname, "..", "android", "app", "build.gradle")
let src = fs.readFileSync(gradlePath, "utf8")

if (src.includes("signingConfig signingConfigs.release")) {
  console.log("already applied")
  process.exit(0)
}

// 1) add release signingConfig after the debug one
const debugBlock = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }`

const withRelease = `${debugBlock.slice(0, -4)}
        release {
            def keyProps = new Properties()
            def keyPropsFile = rootProject.file("key.properties")
            if (keyPropsFile.exists()) {
                keyPropsFile.withInputStream { keyProps.load(it) }
            }
            if (keyProps['storeFile'] != null) {
                storeFile file(keyProps['storeFile'])
                storePassword keyProps['storePassword']
                keyAlias keyProps['keyAlias']
                keyPassword keyProps['keyPassword']
            } else {
                storeFile file('debug.keystore')
                storePassword 'android'
                keyAlias 'androiddebugkey'
                keyPassword 'android'
            }
        }
    }`

if (!src.includes(debugBlock)) {
  console.error("FATAL: expected debug signingConfigs block not found — build.gradle template changed?")
  process.exit(1)
}
src = src.replace(debugBlock, withRelease)

// 2) point the release buildType at it
const oldLine = `release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`
if (!src.includes(oldLine)) {
  console.error("FATAL: release buildType anchor not found")
  process.exit(1)
}
src = src.replace(oldLine, `release {
            signingConfig signingConfigs.release`)

fs.writeFileSync(gradlePath, src)
console.log("Applied release signing config")
