"use client";

import dynamic from "next/dynamic";

/* 平台依赖 window（hash 路由、Cesium），仅在浏览器渲染 */
const App = dynamic(() => import("./App"), {
  ssr: false,
  loading: () => <div className="flex h-screen items-center justify-center text-[13px] text-ink-500">正在载入…</div>,
});

export default function ClientApp() {
  return <App />;
}
