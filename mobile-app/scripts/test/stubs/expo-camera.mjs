// Minimal, controllable `expo-camera` stub for the unit suite.
//
// `CameraView` renders a host element of the same name, so a screen test can
// reach the scanner's `onBarcodeScanned` callback and feed it a payload — no
// camera, no native module. `useCameraPermissions` reports whatever the test has
// put on the shared handle and re-renders subscribers when it changes, so
// "allowed after asking" and "permanently blocked" are both real states a test
// can drive rather than a fixed answer.
//
// Controls (`globalThis.__zenovaCameraTest`):
//   pending      – the OS has not answered yet → `useCameraPermissions()` is null
//   granted      – camera permission currently granted
//   canAskAgain  – the OS will still show its prompt (false → "blocked")
//   requestCalls – how many times the screen asked for permission
//   reset()      – back to the device defaults (granted, not pending)
//   resolve()    – finish a pending permission read
import { createElement, useEffect, useState } from "react";

const store = (globalThis.__zenovaCameraTest ??= {
  pending: false,
  granted: true,
  canAskAgain: true,
  requestCalls: 0,
  listeners: new Set(),
});

function emit() {
  for (const listener of store.listeners) listener();
}

store.reset = () => {
  store.pending = false;
  store.granted = true;
  store.canAskAgain = true;
  store.requestCalls = 0;
  emit();
};

store.resolve = () => {
  store.pending = false;
  emit();
};

export function CameraView(props) {
  return createElement("CameraView", props);
}

export function useCameraPermissions() {
  const [, bump] = useState(0);

  useEffect(() => {
    const listener = () => bump((version) => version + 1);
    store.listeners.add(listener);
    return () => {
      store.listeners.delete(listener);
    };
  }, []);

  const request = async () => {
    store.requestCalls += 1;
    store.pending = false;
    store.granted = true;
    store.canAskAgain = true;
    emit();
    return { granted: true, canAskAgain: true };
  };

  const permission = store.pending
    ? null
    : { granted: store.granted, canAskAgain: store.canAskAgain };

  return [permission, request];
}

export default { CameraView, useCameraPermissions };
