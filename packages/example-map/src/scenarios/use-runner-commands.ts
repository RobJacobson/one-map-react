import { useEffectEvent, useLayoutEffect } from "react";

/** Command fields interpreted by the selected acceptance scene. */
export interface RunnerCommandValue {
  readonly accept?: unknown;
  readonly clamp?: unknown;
  readonly color?: unknown;
  readonly connected?: unknown;
  readonly dem?: unknown;
  readonly enabled?: unknown;
  readonly globe?: unknown;
  readonly height?: unknown;
  readonly id?: unknown;
  readonly latitude?: unknown;
  readonly longitude?: unknown;
  readonly mapStyle?: unknown;
  readonly mode?: unknown;
  readonly moved?: unknown;
  readonly operation?: unknown;
  readonly output?: unknown;
  readonly path?: unknown;
  readonly preset?: unknown;
  readonly shade?: unknown;
  readonly shifted?: unknown;
  readonly target?: unknown;
  readonly terrain?: unknown;
  readonly timeoutMs?: unknown;
  readonly width?: unknown;
  readonly zoom?: unknown;
}

/** Values that acceptance scenes send to the runner as JSON. */
export type RunnerResult = string | number | boolean | object | null | void;

/** A command read from the native acceptance runner. */
export interface RunnerCommand {
  /** Identity used by the runner to match the reply. */
  readonly id: string;
  /** Backend and platform targeted by the command. */
  readonly environment: string;
  /** Action name interpreted by the acceptance screen. */
  readonly action: string;
  /** Optional input for the action. */
  readonly value?: RunnerCommandValue;
}

/**
 * Polls for one command at a time and retries its reply until acknowledged.
 *
 * @param environment - Backend and platform targeted by this screen.
 * @param intervalMs - Poll and retry interval in milliseconds.
 * @param execute - Returns the serialized reply, or undefined if the scene is not ready.
 * @param onTransportError - Optional callback for failed runner communication.
 */
export const useRunnerCommands = (
  environment: string,
  intervalMs: number,
  execute: (command: RunnerCommand) => Promise<string | undefined>,
  onTransportError?: () => void
): void => {
  const executeCommand = useEffectEvent(execute);
  const reportTransportError = useEffectEvent(() => onTransportError?.());

  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    let lastExecutedId: string | undefined;
    let pendingBody: string | undefined;

    const poll = async (): Promise<void> => {
      if (signal.aborted || busy) {
        return;
      }
      busy = true;
      try {
        if (pendingBody === undefined) {
          const response = await fetch(`${runnerUrl}/command`, { signal });
          if (signal.aborted) {
            return;
          }
          if (!response.ok) {
            throw new Error(`Runner GET failed (${response.status}).`);
          }
          const command = parseCommand(await response.json());
          if (
            signal.aborted ||
            !command ||
            command.environment !== environment ||
            command.id === lastExecutedId
          ) {
            return;
          }

          const body = await executeCommand(command);
          if (signal.aborted || body === undefined) {
            return;
          }
          lastExecutedId = command.id;
          pendingBody = body;
        }

        const response = await fetch(`${runnerUrl}/result`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: pendingBody,
          signal,
        });
        if (!response.ok) {
          throw new Error(`Runner POST failed (${response.status}).`);
        }
        pendingBody = undefined;
      } catch {
        if (!signal.aborted) {
          reportTransportError();
        }
      } finally {
        busy = false;
      }
    };

    const timer = setInterval(() => {
      void poll();
    }, intervalMs);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [environment, intervalMs]);
};

const runnerUrl = "http://127.0.0.1:8798";

const parseCommand = (payload: unknown): RunnerCommand | undefined => {
  if (!isRecord(payload)) {
    return undefined;
  }
  const id = "id" in payload ? payload.id : undefined;
  const environment =
    "environment" in payload ? payload.environment : undefined;
  const action = "action" in payload ? payload.action : undefined;
  const value = "value" in payload ? payload.value : undefined;
  if (
    typeof id !== "string" ||
    !id.trim() ||
    typeof environment !== "string" ||
    typeof action !== "string" ||
    !action.trim() ||
    (value !== undefined && !isRecord(value))
  ) {
    return undefined;
  }

  return { id, environment, action, value };
};

const isRecord = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);
