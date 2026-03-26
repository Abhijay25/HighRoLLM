import { z } from 'zod';
import { router, publicProcedure } from './init.js';
import { db } from '../db.js';
import { settings } from '../../../../drizzle/schema.js';
import { eq } from 'drizzle-orm';
import { casino } from '../casino/casino.js';

const pokerActionSchema = z.object({
  type: z.enum(['fold', 'check', 'call', 'raise', 'all-in']),
  amount: z.number().optional(),
});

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
    rooms: publicProcedure.query(() =>
      db.query.rooms.findMany({ with: { tables: true } })
    ),

    players: publicProcedure.query(() =>
      db.query.players.findMany()
    ),

    botProfiles: publicProcedure.query(() =>
      db.query.botProfiles.findMany()
    ),

    joinTable: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string() }))
      .mutation(({ input }) => casino.joinTable(input.tableId, input.playerId)),

    leaveTable: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string() }))
      .mutation(({ input }) => casino.leaveTable(input.tableId, input.playerId)),

    playerAction: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string(), action: pokerActionSchema }))
      .mutation(({ input }) => casino.applyPlayerAction(input.tableId, input.playerId, input.action)),

    cashToChips: publicProcedure
      .input(z.object({ playerId: z.string(), amount: z.number().positive() }))
      .mutation(({ input }) => casino.cashToChips(input.playerId, input.amount)),

    chipsToCash: publicProcedure
      .input(z.object({ playerId: z.string(), amount: z.number().positive() }))
      .mutation(({ input }) => casino.chipsToCash(input.playerId, input.amount)),

    spinSlots: publicProcedure
      .input(z.object({ tableId: z.string(), playerId: z.string(), bet: z.number().positive() }))
      .mutation(({ input }) => casino.spinSlots(input.tableId, input.playerId, input.bet)),

    getTable: publicProcedure
      .input(z.object({ tableId: z.string() }))
      .query(async ({ input }) => {
        const { tables, rooms } = await import('../../../../drizzle/schema.js');
        const table = await db.query.tables.findFirst({ where: eq(tables.id, input.tableId) });
        if (!table) return null;
        const room = await db.query.rooms.findFirst({ where: eq(rooms.id, table.roomId) });
        return { ...table, gameType: room?.gameType ?? 'poker' };
      }),

    createPlayer: publicProcedure
      .input(z.object({ id: z.string(), name: z.string().min(1).max(40), isBot: z.boolean().default(false) }))
      .mutation(async ({ input }) => {
        const { players } = await import('../../../../drizzle/schema.js');
        await db.insert(players).values({
          id: input.id,
          name: input.name,
          isBot: input.isBot,
          cash: 10000,
          chips: 0,
        }).onConflictDoNothing();
        return { ok: true };
      }),
  },
});

export type AppRouter = typeof appRouter;
