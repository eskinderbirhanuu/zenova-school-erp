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
 * Deep-linking is a device concern; a test only needs to know a call was made.
 * `openSettings` resolves (the scanner's "permanently denied" path calls it) and
 * every call is recorded on the shared test handle.
 */
export const Linking = {
  async openSettings() {
    globalThis.__zenovaRnTest.openedSettings = (globalThis.__zenovaRnTest.openedSettings ?? 0) + 1;
  },
  async openURL() {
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

/**
 * `FlatList` renders what the app would show: the optional header plus one
 * element per item via `renderItem`, wrapped in a host element named FlatList.
 * A picker (subject/section chips) is invisible to a test if its items are not
 * rendered, and pressing a chip is how a teacher selects a class.
 */
export function FlatList(props) {
  const { data, renderItem, keyExtractor, ListHeaderComponent, ListEmptyComponent, ...rest } = props;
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
  return createElement("FlatList", rest, ...children);
}

export default {
  Platform,
  AccessibilityInfo,
  useColorScheme,
  Linking,
  StyleSheet,
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Pressable,
  ActivityIndicator,
  TextInput,
  FlatList,
};
