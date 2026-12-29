/** 浏览器侧 API 封装：会话令牌同时走 Cookie 与请求头，兼容内嵌预览环境 */
const KEY = "apm-session";

export const getToken = () => {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
};
export const setToken = (t: string) => {
  try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch {}
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(getToken() ? { "x-session": getToken() } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "网络连接失败，请稍后重试");
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? `请求失败（${res.status}）`);
  return json as T;
}
