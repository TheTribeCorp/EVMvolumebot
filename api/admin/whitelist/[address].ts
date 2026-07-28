/**
 * DELETE /api/admin/whitelist/:address  — remove an address from the whitelist.
 *
 * Requires { adminPassword: string } in the request body or
 * X-Admin-Password header. Verified against ADMIN_PASSWORD env var.
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, whitelistedWalletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function checkAdmin(req: VercelRequest): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return false;
  const fromHeader = req.headers["x-admin-password"] as string | undefined;
  const fromBody = req.body?.adminPassword as string | undefined;
  return fromHeader === adminPassword || fromBody === adminPassword;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "DELETE") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!checkAdmin(req)) {
    res.status(401).json({ error: "Invalid or missing admin password." });
    return;
  }

  const address = (req.query.address as string | undefined)?.trim().toLowerCase();

  if (!address) {
    res.status(400).json({ error: "address path param is required." });
    return;
  }

  const deleted = await db
    .delete(whitelistedWalletsTable)
    .where(eq(whitelistedWalletsTable.address, address))
    .returning();

  if (deleted.length === 0) {
    res.status(404).json({ error: "Address not found in whitelist." });
    return;
  }

  res.json({ removed: address });
}
