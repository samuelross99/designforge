/**
 * Clone Status SSE API Route
 *
 * Provides real-time status updates for a clone via Server-Sent Events.
 *
 * @module designforge/app/api/clones/[cloneId]/status/route
 */

import { NextRequest } from 'next/server';
import { getCloneManager } from '../../../../../lib/clone';
import type { CloneEvent } from '../../../../../lib/types/clone';

type RouteParams = { params: Promise<{ cloneId: string }> };

/**
 * GET /api/clones/[cloneId]/status - SSE endpoint for real-time clone status
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;

  // Create a readable stream for SSE
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeatInterval: NodeJS.Timeout | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const cloneManager = await getCloneManager();
        const cloneState = cloneManager.getClone(cloneId);

        // Check if clone exists
        if (!cloneState) {
          const errorMessage = `event: error\ndata: ${JSON.stringify({
            error: 'Clone not found',
            cloneId,
            timestamp: new Date().toISOString(),
          })}\n\n`;
          controller.enqueue(encoder.encode(errorMessage));
          controller.close();
          return;
        }

        // Send initial connection message with current state
        const connectMessage = `event: connected\ndata: ${JSON.stringify({
          cloneId,
          status: cloneState.metadata.status,
          progress: cloneState.metadata.progress,
          timestamp: new Date().toISOString(),
        })}\n\n`;
        controller.enqueue(encoder.encode(connectMessage));

        // If clone is already complete or failed, send final state and close
        if (['ready', 'failed'].includes(cloneState.metadata.status)) {
          const completeMessage = `event: clone:complete\ndata: ${JSON.stringify({
            cloneId,
            status: cloneState.metadata.status,
            metadata: cloneState.metadata,
            timestamp: new Date().toISOString(),
          })}\n\n`;
          controller.enqueue(encoder.encode(completeMessage));

          // Close after a small delay to ensure message is sent
          setTimeout(() => {
            try {
              controller.close();
            } catch {
              // Stream already closed
            }
          }, 100);
          return;
        }

        // Subscribe to events for this clone
        unsubscribe = cloneManager.subscribe(cloneId, (event: CloneEvent) => {
          try {
            const sseMessage = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(sseMessage));

            // Close stream when clone completes
            if (event.type === 'clone:complete' || event.type === 'clone:failed') {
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
        });

        // Send heartbeat every 30 seconds
        heartbeatInterval = setInterval(() => {
          try {
            // Also send current progress with heartbeat
            const currentState = cloneManager.getClone(cloneId);
            const heartbeat = `event: heartbeat\ndata: ${JSON.stringify({
              timestamp: new Date().toISOString(),
              status: currentState?.metadata.status,
              progress: currentState?.metadata.progress,
            })}\n\n`;
            controller.enqueue(encoder.encode(heartbeat));
          } catch {
            if (heartbeatInterval) {
              clearInterval(heartbeatInterval);
            }
          }
        }, 30000);

        // Clean up on abort
        request.signal.addEventListener('abort', () => {
          if (heartbeatInterval) {
            clearInterval(heartbeatInterval);
          }
          if (unsubscribe) {
            unsubscribe();
          }
        });
      } catch (error) {
        // Send error event
        const errorMessage = `event: error\ndata: ${JSON.stringify({
          error: error instanceof Error ? error.message : 'Unknown error',
          cloneId,
          timestamp: new Date().toISOString(),
        })}\n\n`;
        try {
          controller.enqueue(encoder.encode(errorMessage));
          controller.close();
        } catch {
          // Stream already closed
        }
      }
    },

    cancel() {
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
      }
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
