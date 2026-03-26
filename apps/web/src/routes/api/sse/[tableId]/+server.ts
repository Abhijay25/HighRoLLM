import type { RequestHandler } from '@sveltejs/kit';
import { sseEmitter } from '$lib/server/casino/sse-emitter.js';

export const GET: RequestHandler = ({ params }) => {
  const tableId = params.tableId ?? '*';
  let unsubscribe: (() => void) | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder();

      unsubscribe = sseEmitter.subscribe(tableId, (event) => {
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // stream closed
        }
      });

      // Keepalive ping every 25s
      const interval = setInterval(() => {
        try {
          controller.enqueue(enc.encode(': ping\n\n'));
        } catch {
          clearInterval(interval);
        }
      }, 25000);
    },
    cancel() {
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
};
