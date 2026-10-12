import { test } from "node:test"
import assert from "node:assert/strict"

import {
  SURFACE_MAP,
  TEXT_MAP,
  darkStyleSheet,
  translateColor,
  translateStyle,
} from "./darkPaletteMap.ts"

test("card surfaces darken in the dark scheme", () => {
  const out = translateStyle({ backgroundColor: "rgba(255,255,255,0.96)" })
  assert.equal(out.backgroundColor, "rgba(17,24,39,0.92)")
  assert.equal(translateStyle({ backgroundColor: "#FFFFFF" }).backgroundColor, "#111827")
  assert.equal(translateStyle({ backgroundColor: "#F3F4F6" }).backgroundColor, "#1F2937")
})

test("borders and dividers become translucent white", () => {
  assert.equal(translateStyle({ borderColor: "#E5E7EB" }).borderColor, "rgba(255,255,255,0.14)")
  assert.equal(translateStyle({ borderBottomColor: "#E5E7EB" }).borderBottomColor, "rgba(255,255,255,0.14)")
})

test("text on cards flips light while white labels stay white", () => {
  assert.equal(translateStyle({ color: "#0B0F1A" }).color, "#F9FAFB")
  assert.equal(translateStyle({ color: "#6B7280" }).color, "#9CA3AF")
  assert.equal(translateStyle({ color: "#fff" }).color, "#fff")
  assert.equal(translateStyle({ color: "#FFFFFF" }).color, "#FFFFFF")
  assert.equal(translateStyle({ color: "rgba(255,255,255,0.9)" }).color, "rgba(255,255,255,0.9)")
})

test("a literal used as both background and text resolves per property", () => {
  const out = translateStyle({ backgroundColor: "#0B0F1A", color: "#0B0F1A" })
  assert.equal(out.backgroundColor, "#030712")
  assert.equal(out.color, "#F9FAFB")
})

test("translucent on-gradient chips keep their lightness", () => {
  assert.equal(translateStyle({ backgroundColor: "rgba(255,255,255,0.15)" }).backgroundColor, "rgba(255,255,255,0.15)")
  assert.equal(translateStyle({ backgroundColor: "rgba(255,255,255,0.92)" }).backgroundColor, "rgba(255,255,255,0.92)")
})

test("shadows and non-colour properties are untouched", () => {
  const out = translateStyle({ shadowColor: "#000", borderWidth: 1, opacity: 0.5, flex: 1 })
  assert.deepEqual(out, { shadowColor: "#000", borderWidth: 1, opacity: 0.5, flex: 1 })
})

test("a whole stylesheet is translated key-for-key", () => {
  const out = darkStyleSheet({
    container: { flex: 1, backgroundColor: "#FFFFFF" },
    title: { color: "#0B0F1A", fontSize: 18 },
    scaled: { transform: [{ scale: 2 }] },
  })
  assert.deepEqual(out.container, { flex: 1, backgroundColor: "#111827" })
  assert.deepEqual(out.title, { color: "#F9FAFB", fontSize: 18 })
  assert.deepEqual(out.scaled, { transform: [{ scale: 2 }] })
  assert.deepEqual(Object.keys(out), ["container", "title", "scaled"])
})

test("colour lookup is case-insensitive and leaves unknown values alone", () => {
  assert.equal(translateColor("#6b7280", TEXT_MAP), "#9CA3AF")
  assert.equal(translateColor("#abcdef", TEXT_MAP), "#abcdef")
  assert.equal(translateColor(undefined, SURFACE_MAP), undefined)
})
