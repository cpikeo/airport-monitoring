export async function api(url: string, body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-app": "1" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("网络不可用，请稍后重试");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "业务服务暂不可用");
  return json;
}
