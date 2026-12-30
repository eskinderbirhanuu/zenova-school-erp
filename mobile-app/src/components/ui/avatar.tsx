import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"
import { control, space, type as typeScale } from "../../theme/tokens"
import { useTheme } from "../../theme/theme"

interface AvatarProps {
  /** First letter(s) of the person's name, or an icon when the avatar is decorative. */
  initials?: string
  /** Decorative glyph (e.g. a book icon on a "due soon" card). */
  children?: ReactNode
  /** Renders in a neutral surface instead of the accent tint. */
  muted?: boolean
}

/** 44-pt circle used for people, and for the leading glyph of a list card. */
export function Avatar({ initials, children, muted = false }: AvatarProps) {
  const theme = useTheme()
  return (
    <View
      accessible={false}
      style={[
        styles.avatar,
        { backgroundColor: muted ? theme.sunken : theme.accentSurface },
      ]}
    >
      {children ??
        (initials ? (
          <Text style={[styles.text, { color: muted ? theme.textMuted : theme.accent }]} numberOfLines={1}>
            {initials}
          </Text>
        ) : null)}
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: {
    width: control.avatar,
    height: control.avatar,
    borderRadius: control.avatar / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { ...typeScale.heading, fontWeight: "700", paddingHorizontal: space.hair },
})
