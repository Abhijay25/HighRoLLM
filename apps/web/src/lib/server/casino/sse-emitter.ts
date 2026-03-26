type Listener = (event: unknown) => void;

/** In-process event bus for SSE streaming. Keyed by tableId. */
class SSEEmitter {
  private listeners = new Map<string, Set<Listener>>();

  subscribe(tableId: string, listener: Listener): () => void {
    if (!this.listeners.has(tableId)) this.listeners.set(tableId, new Set());
    this.listeners.get(tableId)!.add(listener);
    return () => this.listeners.get(tableId)?.delete(listener);
  }

  emit(tableId: string, event: unknown): void {
    this.listeners.get(tableId)?.forEach((fn) => fn(event));
    // Also emit to wildcard subscribers (for lobby/global log)
    this.listeners.get('*')?.forEach((fn) => fn({ tableId, ...event as object }));
  }
}

export const sseEmitter = new SSEEmitter();
