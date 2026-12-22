"use client";

import { useEffect } from "react";

/** 历史链接兼容：旧版后台使用 `/#/alerts`，现在后台位于 /admin，保留 hash 并跳转。 */
export default function LegacyHashRedirect() {
  useEffect(() => {
    if (/^#\/[a-z-]+/.test(window.location.hash)) window.location.replace(`/admin${window.location.hash}`);
  }, []);
  return null;
}
