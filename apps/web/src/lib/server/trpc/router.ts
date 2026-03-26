import { z } from 'zod';
import { router, publicProcedure } from './init.js';
import { db } from '../db.js';
import { settings, rooms, tables, players } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { casino } from '../casino/casino.js';

export const appRouter = router({
  // ── Settings ───────────────────────────────────────────────────────────────
  settings: {
    get: publicProcedure
      .input(z.object({ key: z.string() }))
      .query(async ({ input }) => {
        const row = await db.query.settings.findFirst({ where: eq(settings.key, input.key) });
        return row?.value ?? null;
      }),

    set: publicProcedure
      .input(z.object({ key: z.string(), value: z.string() }))
      .mutation(async ({ input }) => {
        await db.insert(settings).values(input).onConflictDoUpdate({
          target: settings.key,
          set: { value: input.value },
        });
        return { ok: true };
      }),
  },

  // ── Casino ─────────────────────────────────────────────────────────────────
  casino: {
    rooms: publicProcedure.query(async () => {
      return db.query.rooms.findMany({ with: { tables: true } });
    }),

    players: publicProcedure.query(async () => {
      return db.query.players.findMany();
    }),

    joinTable: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string() }))
      .mutation(async ({ input }) => {
        return casino.joinTable(input.tableId, input.playerId);
      }),

    leaveTable: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string() }))
      .mutation(async ({ input }) => {
        return casino.leaveTable(input.tableId, input.playerId);
      }),

    playerAction: publicProcedure
      .input(z.object({
        tableId: z.string(),
        playerId: z.string(),
        action: z.object({
          type: z.enum(['fold', 'check', 'call', 'raise', 'all-in']),
          amount: z.number().optional(),
        }),
      }))
      .mutation(async ({ input }) => {
        return casino.applyPlayerAction(input.tableId, input.playerId, input.action);
      }),
  },
});

export type AppRouter = typeof appRouter;
