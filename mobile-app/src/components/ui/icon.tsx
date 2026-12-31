import { StyleSheet, Text, View, type ViewStyle } from "react-native"
import { space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

export type IconName =
  | "camera"
  | "sliders"
  | "staff"
  | "search"
  | "chevron"
  | "close"
  | "globe"
  | "home"
  | "wallet"
  | "chart"
  | "bell"
  | "user"
  | "cal"
  | "check"
  | "lock"
  | "wifi"
  | "shield"
  | "book"
  | "id"
  | "scan"
  | "alert"
  | "refresh"
  | "down"
  | "more"
  | "flash"

interface IconProps {
  name: IconName
  size?: number
  color?: string
}

const STROKE = 2

/**
 * One small geometric icon family drawn with plain Views, so the app has real
 * icons (never emoji) without adding an icon dependency. Icons are decorative:
 * the tappable parent always carries the accessible label.
 *
 * Shapes follow the 2026 design reference: thin strokes, round caps, a 24 box.
 */
export function Icon({ name, size = 20, color }: IconProps) {
  const theme = useTheme()
  const tint = color ?? theme.text
  const box = { width: size, height: size }
  const line = STROKE

  if (name === "chevron") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <Text style={[typeScale.title, { color: tint }]}>›</Text>
      </View>
    )
  }

  if (name === "flash") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.26,
            height: size * 0.46,
            backgroundColor: tint,
            borderRadius: 2,
            transform: [{ skewX: "-18deg" }],
            marginBottom: -size * 0.14,
          }}
        />
        <View
          style={{
            width: size * 0.26,
            height: size * 0.46,
            backgroundColor: tint,
            borderRadius: 2,
            transform: [{ skewX: "-18deg" }],
          }}
        />
      </View>
    )
  }

  if (name === "down") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.42,
            height: size * 0.42,
            borderRightWidth: line,
            borderBottomWidth: line,
            borderColor: tint,
            transform: [{ rotate: "45deg" }, { translateY: -size * 0.1 }],
          }}
        />
      </View>
    )
  }

  if (name === "camera") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size,
            height: size * 0.72,
            borderRadius: size * 0.16,
            borderWidth: line,
            borderColor: tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: size * 0.3,
              height: size * 0.3,
              borderRadius: size * 0.15,
              backgroundColor: tint,
            }}
          />
        </View>
      </View>
    )
  }

  if (name === "scan") {
    const corner = {
      position: "absolute" as const,
      width: size * 0.3,
      height: size * 0.3,
      borderColor: tint,
    }
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View style={[corner, { top: 0, left: 0, borderTopWidth: line, borderLeftWidth: line, borderTopLeftRadius: size * 0.16 }]} />
        <View style={[corner, { top: 0, right: 0, borderTopWidth: line, borderRightWidth: line, borderTopRightRadius: size * 0.16 }]} />
        <View style={[corner, { bottom: 0, left: 0, borderBottomWidth: line, borderLeftWidth: line, borderBottomLeftRadius: size * 0.16 }]} />
        <View style={[corner, { bottom: 0, right: 0, borderBottomWidth: line, borderRightWidth: line, borderBottomRightRadius: size * 0.16 }]} />
        <View style={{ width: size * 0.5, height: line, borderRadius: 1, backgroundColor: tint }} />
      </View>
    )
  }

  if (name === "sliders") {
    const knobs = [0.2, 0.55, 0.35]
    return (
      <View style={[styles.center, box, { gap: space.xs }]} accessible={false}>
        {knobs.map((knob, index) => (
          <View key={index} style={[styles.sliderRow, { width: size }]}>
            <View style={{ flex: 1, height: line, borderRadius: 1, backgroundColor: tint }} />
            <View
              style={{
                width: size * 0.24,
                height: size * 0.24,
                borderRadius: size * 0.12,
                backgroundColor: tint,
                marginLeft: knob * size * 0.3,
              }}
            />
          </View>
        ))}
      </View>
    )
  }

  if (name === "staff" || name === "user") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.4,
            height: size * 0.4,
            borderRadius: size * 0.2,
            backgroundColor: tint,
          }}
        />
        <View
          style={{
            width: size * 0.72,
            height: size * 0.34,
            borderTopLeftRadius: size * 0.34,
            borderTopRightRadius: size * 0.34,
            backgroundColor: tint,
            marginTop: space.hair,
          }}
        />
      </View>
    )
  }

  if (name === "search") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.7,
            height: size * 0.7,
            borderRadius: size * 0.35,
            borderWidth: line,
            borderColor: tint,
          }}
        />
        <View
          style={{
            position: "absolute",
            width: line,
            height: size * 0.34,
            borderRadius: 1,
            backgroundColor: tint,
            transform: [{ rotate: "-45deg" }],
            right: size * 0.06,
            bottom: size * 0.02,
          }}
        />
      </View>
    )
  }

  if (name === "globe") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.8,
            height: size * 0.8,
            borderRadius: size * 0.4,
            borderWidth: line,
            borderColor: tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View style={{ width: size * 0.8, height: line, backgroundColor: tint }} />
        </View>
      </View>
    )
  }

  if (name === "home") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.5,
            height: size * 0.5,
            borderLeftWidth: line,
            borderTopWidth: line,
            borderColor: tint,
            transform: [{ rotate: "45deg" }],
            marginTop: size * 0.16,
            borderTopLeftRadius: 2,
          }}
        />
        <View
          style={{
            position: "absolute",
            bottom: size * 0.14,
            width: size * 0.62,
            height: size * 0.3,
            borderLeftWidth: line,
            borderRightWidth: line,
            borderBottomWidth: line,
            borderColor: tint,
            borderBottomLeftRadius: size * 0.12,
            borderBottomRightRadius: size * 0.12,
          }}
        />
      </View>
    )
  }

  if (name === "wallet") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.86,
            height: size * 0.62,
            borderRadius: size * 0.16,
            borderWidth: line,
            borderColor: tint,
          }}
        />
        <View
          style={{
            position: "absolute",
            right: size * 0.12,
            width: size * 0.12,
            height: size * 0.12,
            borderRadius: size * 0.06,
            backgroundColor: tint,
          }}
        />
      </View>
    )
  }

  if (name === "chart") {
    const bars = [0.45, 1, 0.7]
    return (
      <View style={[styles.center, box, styles.rowEnd]} accessible={false}>
        {bars.map((h, i) => (
          <View key={i} style={{ width: line, height: size * 0.7 * h, borderRadius: 1, backgroundColor: tint }} />
        ))}
      </View>
    )
  }

  if (name === "bell") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.56,
            height: size * 0.54,
            borderWidth: line,
            borderColor: tint,
            borderTopLeftRadius: size * 0.28,
            borderTopRightRadius: size * 0.28,
            borderBottomWidth: 0,
          }}
        />
        <View style={{ width: size * 0.72, height: line, backgroundColor: tint }} />
        <View
          style={{
            width: size * 0.16,
            height: line,
            marginTop: space.hair,
            borderRadius: 1,
            backgroundColor: tint,
          }}
        />
      </View>
    )
  }

  if (name === "cal") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.86,
            height: size * 0.74,
            borderRadius: size * 0.16,
            borderWidth: line,
            borderColor: tint,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <View style={{ width: size * 0.86, height: line, backgroundColor: tint }} />
        </View>
      </View>
    )
  }

  if (name === "check") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.42,
            height: size * 0.75,
            borderRightWidth: line,
            borderBottomWidth: line,
            borderColor: tint,
            transform: [{ rotate: "40deg" }],
          }}
        />
      </View>
    )
  }

  if (name === "lock") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.34,
            height: size * 0.3,
            borderWidth: line,
            borderBottomWidth: 0,
            borderColor: tint,
            borderTopLeftRadius: size * 0.2,
            borderTopRightRadius: size * 0.2,
          }}
        />
        <View
          style={{
            width: size * 0.78,
            height: size * 0.5,
            borderRadius: size * 0.16,
            borderWidth: line,
            borderColor: tint,
            marginTop: -1,
          }}
        />
      </View>
    )
  }

  if (name === "wifi") {
    const arc = { position: "absolute" as const, borderWidth: line, borderColor: tint }
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View style={[arc, { width: size * 0.9, height: size * 0.9, borderRadius: size * 0.45, borderColor: "transparent", borderTopColor: tint }]} />
        <View style={[arc, { width: size * 0.56, height: size * 0.56, borderRadius: size * 0.28, borderColor: "transparent", borderTopColor: tint }]} />
        <View
          style={{
            position: "absolute",
            bottom: size * 0.16,
            width: size * 0.12,
            height: size * 0.12,
            borderRadius: size * 0.06,
            backgroundColor: tint,
          }}
        />
      </View>
    )
  }

  if (name === "shield") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.76,
            height: size * 0.82,
            borderWidth: line,
            borderColor: tint,
            borderTopLeftRadius: size * 0.16,
            borderTopRightRadius: size * 0.16,
            borderBottomLeftRadius: size * 0.4,
            borderBottomRightRadius: size * 0.4,
          }}
        />
      </View>
    )
  }

  if (name === "book") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.76,
            height: size * 0.82,
            borderWidth: line,
            borderColor: tint,
            borderTopLeftRadius: size * 0.12,
            borderBottomRightRadius: size * 0.12,
          }}
        />
      </View>
    )
  }

  if (name === "id") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.92,
            height: size * 0.66,
            borderRadius: size * 0.16,
            borderWidth: line,
            borderColor: tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View style={{ width: size * 0.2, height: size * 0.2, borderRadius: size * 0.1, backgroundColor: tint }} />
        </View>
      </View>
    )
  }

  if (name === "alert") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.8,
            height: size * 0.7,
            borderLeftWidth: size * 0.4,
            borderRightWidth: size * 0.4,
            borderBottomWidth: size * 0.7,
            borderColor: "transparent",
            borderBottomColor: tint,
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
          }}
        />
      </View>
    )
  }

  if (name === "refresh") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <View
          style={{
            width: size * 0.74,
            height: size * 0.74,
            borderRadius: size * 0.37,
            borderWidth: line,
            borderColor: tint,
            borderRightColor: "transparent",
          }}
        />
      </View>
    )
  }

  if (name === "more") {
    return (
      <View style={[styles.center, box, styles.rowEnd]} accessible={false}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              width: size * 0.16,
              height: size * 0.16,
              borderRadius: size * 0.08,
              backgroundColor: tint,
              marginHorizontal: size * 0.06,
            }}
          />
        ))}
      </View>
    )
  }

  // close
  return (
    <View style={[styles.center, box]} accessible={false}>
      <View
        style={{
          position: "absolute",
          width: size * 0.7,
          height: line,
          borderRadius: 1,
          backgroundColor: tint,
          transform: [{ rotate: "45deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size * 0.7,
          height: line,
          borderRadius: 1,
          backgroundColor: tint,
          transform: [{ rotate: "-45deg" }],
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  sliderRow: { flexDirection: "row", alignItems: "center" },
  rowEnd: { flexDirection: "row", alignItems: "flex-end", gap: space.xs } as ViewStyle,
})
