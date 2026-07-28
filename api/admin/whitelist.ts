/**
 * Admin whitelist management.
 *
 * GET  /api/admin/whitelist          — list all whitelisted addresses
 * POST /api/admin/whitelist          — add address to whitelist
 *
 * All methods require { adminPassword: string } in the request body (POST)
 * or the X-Admin-Password header (GET). Verified against ADMIN_PASSWORD env var.
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { db, whitelistedWalletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

function checkAdmin(req: VercelRequest): boolean {
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) return false;
  // Accept password from header OR body
  const fromHeader = req.headers["x-admin-password"] as string | undefined;
  const fromBody = req.body?.adminPassword as string | undefined;
  return fromHeader === adminPassword || fromBody === adminPassword;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!checkAdmin(req)) {
    res.status(401).json({ error: "Invalid or missing admin password." });
    return;
  }

  // ── GET: list all whitelisted addresses ──────────────────────────────────
  if (req.method === "GET") {
    const rows = await db
      .select()
      .from(whitelistedWalletsTable)
      .orderBy(whitelistedWalletsTable.addedAt);
    res.json(
      rows.map((r) => ({
        id: r.id,
        address: r.address,
        label: r.label ?? null,
        addedAt: r.addedAt.toISOString(),
      })),
    );
    return;
  }

  // ── POST: add an address ─────────────────────────────────────────────────
  if (req.method === "POST") {
    const { address, label } = req.body ?? {};

    if (!address || typeof address !== "string") {
      res.status(400).json({ error: "address is required." });
      return;
    }

    const normalised = address.trim().toLowerCase();

    // Upsert — ignore if already present
    const [row] = await db
      .insert(whitelistedWalletsTable)
      .values({ address: normalised, label: label ?? null })
      .onConflictDoUpdate({
        target: whitelistedWalletsTable.address,
        set: { label: label ?? null },
      })
      .returning();

    res.status(201).json({
      id: row.id,
      address: row.address,
      label: row.label ?? null,
      addedAt: row.addedAt.toISOString(),
    });
    return;
  }

  res.status(405).json({ error: "Method not allowed" });
}
