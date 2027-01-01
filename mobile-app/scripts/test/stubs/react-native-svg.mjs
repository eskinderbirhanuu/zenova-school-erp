// Minimal `react-native-svg` stub for the unit suite.
//
// The real package draws through native views. A test cares that the ring is
// rendered with the right value, not about pixels, so each primitive becomes a
// host element carrying the same props.
import { createElement } from "react";

export function Svg(props) {
  return createElement("Svg", props, props.children);
}

export function Circle(props) {
  return createElement("Circle", props);
}

export default Svg;
