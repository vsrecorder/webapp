"use client";

import { useEffect } from "react";

import { watchThemeChange } from "@app/utils/themeTransitionGuard";

// テーマが切り替わる瞬間だけ、全要素のトランジションを止める(理由と仕組みは utils/themeTransitionGuard)
export default function ThemeChangeTransitionGuard() {
  useEffect(() => watchThemeChange(), []);
  return null;
}
