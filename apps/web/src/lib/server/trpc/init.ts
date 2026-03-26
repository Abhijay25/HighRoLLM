import { initTRPC } from '@trpc/server';
import type { RequestEvent } from '@sveltejs/kit';

export interface Context {
  event: RequestEvent;
}

export function createContext(event: RequestEvent): Context {
  return { event };
}

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;
