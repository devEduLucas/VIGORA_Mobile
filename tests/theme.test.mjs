import test from "node:test";
import assert from "node:assert/strict";
import { darkColors, lightColors } from "../src/shared/theme/colors.ts";

function luminance(hex) {
  const rgb = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return linear.reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test("dark and light palettes keep accessible text contrast", () => {
  for (const palette of [darkColors, lightColors]) {
    assert.ok(contrast(palette.text, palette.surface) >= 4.5, "primary text");
    assert.ok(contrast(palette.textMuted, palette.surface) >= 4.5, "muted text");
    assert.ok(contrast(palette.textSubtle, palette.surface) >= 4.5, "subtle text");
    assert.ok(contrast(palette.onPrimary, palette.primary) >= 4.5, "text on primary");
  }
});

test("both palettes expose the same semantic tokens", () => {
  assert.deepEqual(Object.keys(darkColors).sort(), Object.keys(lightColors).sort());
});
