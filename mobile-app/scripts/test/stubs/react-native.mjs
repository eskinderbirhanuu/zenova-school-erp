// Minimal `react-native` stub for the unit suite.
//
// Two kinds of surface live here, and nothing else:
//
//  1. Platform APIs the testable modules read: `Platform.OS`,
//     `AccessibilityInfo` (reduce motion) and `useColorScheme()` (the theme
//     provider). Values are controllable per test through a globalThis handle —
//     same pattern as the SecureStore reset — so a `.ts` test never has to
//     import a `.mjs` stub. Defaults stay truthful to a device: iOS, motion not
//     reduced, light scheme.
//
//  2. Host components (`View`, `Text`, `ScrollView`, `Pressable`,
//     `ActivityIndicator`, `TextInput`) and a `FlatList` that renders its
//     items, as thin functions that render an element of the same
//     name, plus `StyleSheet`. `react-test-renderer` then produces a real tree
//     that a screen test can assert on. Any component not listed here stays
//     undefined on purpose: a screen that needs one should fail loudly and get
//     it added deliberately, not silently render nothing.
import { createElement } from "react";

const controls = (globalThis.__zenovaRnTest ??= {
  reduceMotion: false,
  platformOS: "ios",
  failReduceMotionQuery: false,
  reduceMotionListeners: new Set(),
  colorScheme: "light",
});

export const Platform = {
  get OS() {
    return globalThis.__zenovaRnTest.platformOS;
  },
  select(spec) {
    return spec && "ios" in spec ? spec.ios : spec?.default;
  },
};

export const AccessibilityInfo = {
  async isReduceMotionEnabled() {
    const current = globalThis.__zenovaRnTest;
    if (current.failReduceMotionQuery) throw new Error("preference unavailable");
    return current.reduceMotion;
  },
  addEventListener(_type, callback) {
    globalThis.__zenovaRnTest.reduceMotionListeners.add(callback);
    return {
      remove: () => globalThis.__zenovaRnTest.reduceMotionListeners.delete(callback),
    };
  },
};

export function useColorScheme() {
  return globalThis.__zenovaRnTest.colorScheme;
}

/**
 * Window dimensions: a phone by default; tests widen the handle for the tablet
 * layout (768) without touching a device.
 */
export function useWindowDimensions() {
  const current = globalThis.__zenovaRnTest;
  return {
    width: current.windowWidth ?? 390,
    height: current.windowHeight ?? 844,
    scale: 1,
    fontScale: current.fontScale ?? 1,
  };
}

/**
 * AppState and Keyboard: a screen (the partner strip) listens for background
 * and keyboard events. Tests fire them through the shared handle:
 *   globalThis.__zenovaRnTest.fireAppState("background")
 *   globalThis.__zenovaRnTest.fireKeyboard("show")
 */
const appStateListeners = new Set();
const keyboardListeners = new Map();

export const AppState = {
  get currentState() {
    return globalThis.__zenovaRnTest.appState ?? "active";
  },
  addEventListener(type, callback) {
    if (type !== "change") return { remove: () => {} };
    appStateListeners.add(callback);
    return { remove: () => appStateListeners.delete(callback) };
  },
};

globalThis.__zenovaRnTest = globalThis.__zenovaRnTest ?? {};
globalThis.__zenovaRnTest.appStateListeners = appStateListeners;
globalThis.__zenovaRnTest.keyboardListeners = keyboardListeners;
globalThis.__zenovaRnTest.fireAppState = (state) => {
  globalThis.__zenovaRnTest.appState = state;
  // RN calls the handler with the new state string, not an event object.
  for (const listener of appStateListeners) listener(state);
};

globalThis.__zenovaRnTest.fireKeyboard = (kind) => {
  const event = kind === "show" ? "keyboardDidShow" : "keyboardDidHide";
  globalThis.__zenovaRnTest.keyboardVisible = kind === "show";
  for (const listener of keyboardListeners.get(event) ?? []) listener({ endCoordinates: { height: 0 } });
};

export const Keyboard = {
  addListener(event, callback) {
    const list = keyboardListeners.get(event) ?? new Set();
    list.add(callback);
    keyboardListeners.set(event, list);
    return { remove: () => list.delete(callback) };
  },
  dismiss() {},
};

/**
 * A deterministic `Animated` stub: `timing` completes synchronously (sets the
 * value to `toValue` and calls `start`'s callback) so cross-fades settle inside
 * `act()` without a fake clock. `Value` keeps its own listener list so screens
 * that read the animated value still see the change.
 */
class AnimatedValue {
  constructor(value) {
    this._value = value;
    this._listeners = new Set();
  }
  setValue(value) {
    this._value = value;
    for (const listener of this._listeners) listener({ value });
  }
  addListener(listener) {
    this._listeners.add(listener);
    return String(this._listeners.size);
  }
  removeAllListeners() {
    this._listeners.clear();
  }
  stopAnimation(callback) {
    if (callback) callback(this._value);
  }
}

function logAnimation(entry) {
  const log = (globalThis.__zenovaRnTest.animationLog ??= []);
  log.push(entry);
}

const Animated = {
  Value: AnimatedValue,
  View: host("AnimatedView"),
  Text: host("AnimatedText"),
  timing(value, config) {
    return {
      start(callback) {
        logAnimation({ kind: "timing-start", toValue: config.toValue, duration: config.duration });
        value.setValue(config.toValue);
        if (callback) callback({ finished: true });
      },
      stop() {
        logAnimation({ kind: "timing-stop" });
      },
    };
  },
  parallel(animations) {
    return {
      start(callback) {
        for (const animation of animations) animation.start();
        if (callback) callback({ finished: true });
      },
      stop() {},
    };
  },
  sequence(animations) {
    return {
      start(callback) {
        for (const animation of animations) animation.start();
        if (callback) callback({ finished: true });
      },
      stop() {},
    };
  },
  loop(animation) {
    return {
      start(callback) {
        logAnimation({ kind: "loop-start" });
        animation.start();
        if (callback) callback({ finished: true });
      },
      stop() {
        logAnimation({ kind: "loop-stop" });
      },
    };
  },
};

/** Linear/eased interpolators are identity functions in the synchronous stub. */
export const Easing = {
  linear: (t) => t,
  ease: (t) => t,
  in: (fn) => fn,
  out: (fn) => fn,
  inOut: (fn) => fn,
  bezier: () => (t) => t,
};

export { Animated };

export const Image = host("Image");

/**
 * Deep-linking is a device concern; a test only needs to know a call was made.
 * `openSettings` resolves (the scanner's "permanently denied" path calls it) and
 * every call is recorded on the shared test handle.
 */
export const Share = {
  share: async () => ({ action: "sharedAction" }),
  sharedAction: "sharedAction",
  dismissedAction: "dismissedAction",
};

export const Linking = {
  async openSettings() {
    globalThis.__zenovaRnTest.openedSettings = (globalThis.__zenovaRnTest.openedSettings ?? 0) + 1;
  },
  async openURL(url) {
    const list = (globalThis.__zenovaRnTest.openedUrls ??= []);
    list.push(String(url));
    return true;
  },
  async canOpenURL() {
    return true;
  },
};

/**
 * `StyleSheet.create` is an identity function here: RN's registry only adds
 * numeric ids and platform perf, and a plain object keeps styles readable in an
 * assertion. The dark-scheme translation (`scheme.ts`) and the style proxy run
 * unchanged on top of it.
 */
export const StyleSheet = {
  create(styles) {
    return styles;
  },
  flatten(style) {
    if (!style) return {};
    if (!Array.isArray(style)) return style;
    return Object.assign({}, ...style.map((entry) => StyleSheet.flatten(entry)));
  },
  compose(first, second) {
    return [first, second];
  },
  absoluteFillObject: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  // RN exposes this as a registered style id; the same rule as a plain object is
  // equivalent for rendering (the QR scanner stacks the camera behind its frame).
  absoluteFill: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  hairlineWidth: 1,
};

/** A host component: renders `<name …>` so the renderer tree shows the real tag. */
function host(name) {
  return function HostComponent(props) {
    return createElement(name, props);
  };
}

export const View = host("View");
export const Text = host("Text");
export const ScrollView = host("ScrollView");
export const KeyboardAvoidingView = host("KeyboardAvoidingView");
export const Pressable = host("Pressable");
export const ActivityIndicator = host("ActivityIndicator");
export const TextInput = host("TextInput");

/** `Modal` renders its children only while visible, like the real component. */
export function Modal({ visible, children, ...rest }) {
  if (!visible) return null;
  return createElement("Modal", rest, children);
}

/**
 * `FlatList` renders what the app would show: the optional header plus one
 * element per item via `renderItem`, wrapped in a host element named FlatList.
 * A picker (subject/section chips) is invisible to a test if its items are not
 * rendered, and pressing a chip is how a teacher selects a class.
 */
export function FlatList(props) {
  const { data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent, ListEmptyComponent, ...rest } = props;
  const children = [];
  if (ListHeaderComponent) {
    children.push(
      typeof ListHeaderComponent === "function"
        ? createElement(ListHeaderComponent, { key: "header" })
        : ListHeaderComponent,
    );
  }
  const items = data ?? [];
  items.forEach((item, index) => {
    const key = keyExtractor ? keyExtractor(item, index) : index;
    children.push(createElement(renderItem, { item, index, key }));
  });
  if (items.length === 0 && ListEmptyComponent) {
    children.push(
      typeof ListEmptyComponent === "function"
        ? createElement(ListEmptyComponent, { key: "empty" })
        : ListEmptyComponent,
    );
  }
  if (ListFooterComponent) {
    children.push(
      typeof ListFooterComponent === "function"
        ? createElement(ListFooterComponent, { key: "footer" })
        : ListFooterComponent,
    );
  }
  return createElement("FlatList", rest, ...children);
}

export default {
  Platform,
  AccessibilityInfo,
  useColorScheme,
  useWindowDimensions,
  AppState,
  Keyboard,
  Animated,
  Easing,
  Image,
  Linking,
  StyleSheet,
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Pressable,
  ActivityIndicator,
  TextInput,
  Modal,
  FlatList,
};
