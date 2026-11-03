// In-memory `expo-device` stub for the unit suite.
//
// `push.ts` gates token registration on `Device.isDevice`, read through a
// namespace import (`import * as Device from "expo-device"`) — the same shape
// the real module has, where `isDevice` is a named export. A namespace property
// only tracks a live binding when the module exports a reassignable `let`, so
// the control handle below publishes a setter that updates it; a test can then
// flip `globalThis.__zenovaExpoDeviceTest.isDevice` and the module sees it.
//
// Default stays truthful to a device: a real handset, not a simulator.
export let isDevice = true

if (!globalThis.__zenovaExpoDeviceTest) {
  globalThis.__zenovaExpoDeviceTest = {
    get isDevice() {
      return isDevice
    },
    set isDevice(value) {
      isDevice = Boolean(value)
    },
  }
}
