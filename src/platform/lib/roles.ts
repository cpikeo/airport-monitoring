/** 三端共用的角色与权限定义（服务端强制执行，客户端仅用于界面呈现） */
import type { Right } from "./runway-domain";
import type { CollectionName } from "./collections";

export type RoleKey = "admin" | "tower" | "applicant" | "patrol" | "viewer";

export interface RoleDef {
  label: string;
  rights: Right[];
  /** 可写的台账集合 */
  write: CollectionName[] | "*";
}

export const ROLE_DEFS: Record<RoleKey, RoleDef> = {
  admin: {
    label: "系统管理员",
    rights: ["apply", "direct", "patrol", "view", "inspections", "all", "pre", "entry", "exit", "track", "status"],
    write: "*",
  },
  tower: {
    label: "塔台审批人员",
    rights: ["view", "inspections", "all", "pre", "entry", "exit", "track", "status"],
    write: ["alerts", "runway"],
  },
  applicant: { label: "跑道申请人员", rights: ["apply", "view", "status"], write: ["alerts"] },
  patrol: { label: "场务巡检人员", rights: ["patrol", "apply", "direct", "view", "inspections", "status"], write: ["alerts", "patrol"] },
  viewer: { label: "跑道业务查看人员", rights: ["view", "inspections", "all", "status"], write: [] },
};

export const canWrite = (role: RoleKey, c: CollectionName) => {
  const w = ROLE_DEFS[role].write;
  return c !== "logs" && (w === "*" || w.includes(c));
};

export const DEMO_PASSWORD = "Airport@2026";
export const DEMO_CODE = "582941";

export const DEMO_ACCOUNTS: { account: string; name: string; role: RoleKey; personId: string }[] = [
  { account: "admin", name: "陈维", role: "admin", personId: "P-1001" },
  { account: "tower", name: "王磊", role: "tower", personId: "P-1006" },
  { account: "liuyang", name: "刘洋", role: "applicant", personId: "P-1003" },
  { account: "zhaomin", name: "赵敏", role: "patrol", personId: "P-1004" },
  { account: "viewer", name: "周婷", role: "viewer", personId: "P-1008" },
];

export interface SessionUser {
  account: string;
  name: string;
  role: RoleKey;
  personId: string;
}
