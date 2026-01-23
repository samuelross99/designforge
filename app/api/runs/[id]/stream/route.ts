import { NextRequest } from 'next/server';
import { eventEmitter } from '../../../../../lib/server/event-emitter';
import type { DesignForgeEvent } from '../../../../../lib/server/types';

/**
 * GET /api/runs/[id]/stream - SSE endpoint for real-time updates
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: runId } = await params;

  // Create a readable stream for SSE
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      // Send initial connection message
      const connectMessage = `event: connected\ndata: ${JSON.stringify({ runId, timestamp: new Date().toISOString() })}\n\n`;
      controller.enqueue(encoder.encode(connectMessage));

      // Subscribe to events for this run
      unsubscribe = eventEmitter.subscribe((event: DesignForgeEvent) => {
        try {
          const sseMessage = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(sseMessage));

          // Close stream when run completes
          if (event.type === 'run:complete' || event.type === 'run:error') {
            setTimeout(() => {
              try {
                controller.close();
              } catch {
                // Stream already closed
              }
            }, 1000);
          }
        } catch {
          // Client disconnected
        }
      }, runId);

      // Send heartbeat every 30 seconds
      const heartbeatInterval = setInterval(() => {
        try {
          const heartbeat = `event: heartbeat\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`;
          controller.enqueue(encoder.encode(heartbeat));
        } catch {
          clearInterval(heartbeatInterval);
        }
      }, 30000);

      // Clean up on close
      request.signal.addEventListener('abort', () => {
        clearInterval(heartbeatInterval);
        if (unsubscribe) {
          unsubscribe();
        }
      });
    },

    cancel() {
      if (unsubscribe) {
        unsubscribe();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
