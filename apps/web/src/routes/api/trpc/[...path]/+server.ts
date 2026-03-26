import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import type { RequestHandler } from '@sveltejs/kit';
import { appRouter } from '$lib/server/trpc/router.js';
import { createContext } from '$lib/server/trpc/init.js';

const handler: RequestHandler = (event) => {
  return fetchRequestHandler({
    endpoint: '/api/trpc',
    req: event.request,
    router: appRouter,
    createContext: () => createContext(event),
  });
};

export const GET = handler;
export const POST = handler;
