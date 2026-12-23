"use client";

import App from "@/airport/App";
import { installLocalApi } from "@/local/localApi";

// 在任何组件挂载之前安装浏览器端本地数据服务（拦截 /api/state 等请求）
if (typeof window !== "undefined") installLocalApi();

export default function AirportApp() {
  return <App />;
}
