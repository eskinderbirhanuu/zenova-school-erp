import { StyleSheet, Text, View } from "react-native"
import { space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

export type IconName = "camera" | "sliders" | "staff" | "search" | "chevron" | "close" | "globe"

interface IconProps {
  name: IconName
  size?: number
  color?: string
}

/**
 * One small geometric icon family drawn with plain Views, so the app has real
 * icons (never emoji) without adding an icon dependency. Icons are decorative:
 * the tappable parent always carries the accessible label.
 */
export function Icon({ name, size = 20, color }: IconProps) {
  const theme = useTheme()
  const tint = color ?? theme.text
  const box = { width: size, height: size }

  if (name === "chevron") {
    return (
      <View style={[styles.center, box]} accessible={false}>
        <Text style={[typeScale.title, { color: tint }]}>›</Text>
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
            borderWidth: 2,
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

  if (name === "sliders") {
    const knobs = [0.2, 0.55, 0.35]
    return (
      <View style={[styles.center, box, { gap: space.xs }]} accessible={false}>
        {knobs.map((knob, index) => (
          <View key={index} style={[styles.sliderRow, { width: size }]}>
            <View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: tint }} />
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

  if (name === "staff") {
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
            borderWidth: 2,
            borderColor: tint,
          }}
        />
        <View
          style={{
            position: "absolute",
            width: 2,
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
            borderWidth: 2,
            borderColor: tint,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View style={{ width: size * 0.8, height: 2, backgroundColor: tint }} />
        </View>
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
          height: 2,
          borderRadius: 1,
          backgroundColor: tint,
          transform: [{ rotate: "45deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size * 0.7,
          height: 2,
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
})
