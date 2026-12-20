import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, isValidSession } from "./auth";

export async function isOwnerRequest(): Promise<boolean> {
  const jar = await cookies();
  return isValidSession(jar.get(SESSION_COOKIE)?.value);
}

export async function requireOwner(): Promise<void> {
  if (!(await isOwnerRequest())) redirect("/login");
}
