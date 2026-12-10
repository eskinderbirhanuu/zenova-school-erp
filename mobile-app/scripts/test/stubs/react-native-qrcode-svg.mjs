// Minimal `react-native-qrcode-svg` stub for the unit suite.
//
// The real component renders SVG paths through `react-native-svg` (a native
// module). A test does not care about the pixels — it cares that the teacher is
// shown *a* provisioning QR code for the secret the server returned — so this
// renders a host element carrying the same props (`value`, `size`) and lets a
// render test assert on them.
import { createElement } from "react";

export default function QRCode(props) {
  return createElement("QRCode", props);
}

export { QRCode };
