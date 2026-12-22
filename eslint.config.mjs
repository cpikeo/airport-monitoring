import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  // Keep the starter on the flat config export that actually runs under the pinned ESLint/Next toolchain.
  ...nextCoreWebVitals,
  {
    // 迁移自原 Vite 工程的视图沿用「筛选变化时重置分页 / 跳转时打开抽屉」的 effect 模式；
    // 该 React Compiler 严格规则不影响运行正确性，逐步重构前先关闭，避免淹没真实问题。
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/**", "assets-src/**"]),
]);
