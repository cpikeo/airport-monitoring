/* 北京时间（UTC+8）字符串工具：YYYY-MM-DDTHH:mm */
export const nowMinute = () => new Date(Date.now() + 28_800_000).toISOString().slice(0, 16);
export const nowSecond = () => new Date(Date.now() + 28_800_000).toISOString().slice(0, 19);
export const shiftMinutes = (t: string, minutes: number) =>
  new Date(Date.parse(t.slice(0, 16) + "Z") + minutes * 60_000).toISOString().slice(0, 16);
