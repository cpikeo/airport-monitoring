import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(password, salt, 32).toString("hex") };
}
export const verifyPassword = (password: string, salt: string, hash: string) =>
  timingSafeEqual(Buffer.from(hashPassword(password, salt).hash, "hex"), Buffer.from(hash, "hex"));
export const token = () => randomBytes(24).toString("base64url");
export const sixDigits = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const initialPassword = () => `Bs@${randomBytes(4).toString("hex")}`;
