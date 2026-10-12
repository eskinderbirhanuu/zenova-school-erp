import { test } from "node:test"
import assert from "node:assert/strict"

import { classifyEndpoint, connectionLabelKey } from "./connectionMode.ts"

test("loopback endpoints are local", () => {
  assert.equal(classifyEndpoint("http://localhost:8000"), "local")
  assert.equal(classifyEndpoint("http://127.0.0.1:8000/api/v1"), "local")
})

test("RFC1918 and link-local addresses are local", () => {
  assert.equal(classifyEndpoint("http://10.223.249.133"), "local")
  assert.equal(classifyEndpoint("http://192.168.1.6:8000"), "local")
  assert.equal(classifyEndpoint("http://172.16.0.9"), "local")
  assert.equal(classifyEndpoint("http://172.31.255.254"), "local")
  assert.equal(classifyEndpoint("http://169.254.10.4"), "local")
})

test("addresses just outside the private ranges are not local", () => {
  assert.equal(classifyEndpoint("http://172.15.0.1"), "cloud")
  assert.equal(classifyEndpoint("http://172.32.0.1"), "cloud")
  assert.equal(classifyEndpoint("http://11.0.0.1"), "cloud")
  assert.equal(classifyEndpoint("http://192.169.1.1"), "cloud")
})

test("single-label and mDNS hostnames are local", () => {
  assert.equal(classifyEndpoint("http://zenova-server"), "local")
  assert.equal(classifyEndpoint("https://school.local"), "local")
})

test("public hostnames and school domains are cloud", () => {
  assert.equal(classifyEndpoint("https://omega.zenova.et"), "cloud")
  assert.equal(classifyEndpoint("https://zenova-license-server-8kzq.onrender.com"), "cloud")
})

test("a URL without a scheme is still classified", () => {
  assert.equal(classifyEndpoint("192.168.1.6:8000"), "local")
  assert.equal(classifyEndpoint("school.zenova.et"), "cloud")
})

test("missing or malformed input falls back to cloud instead of guessing", () => {
  assert.equal(classifyEndpoint(""), "cloud")
  assert.equal(classifyEndpoint(null), "cloud")
  assert.equal(classifyEndpoint(undefined), "cloud")
  assert.equal(classifyEndpoint("http://"), "cloud")
})

test("every connection state maps to a translation key", () => {
  assert.equal(connectionLabelKey("local"), "connectionLocal")
  assert.equal(connectionLabelKey("cloud"), "connectionCloud")
  assert.equal(connectionLabelKey("offline"), "connectionOffline")
  assert.equal(connectionLabelKey("checking"), "connectionChecking")
})
