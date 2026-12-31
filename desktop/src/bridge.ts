import { isTauri, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Command, type Child } from "@tauri-apps/plugin-shell";
let child: Child | null = null,
  starting: Promise<void> | null = null,
  sequence = 0,
  generation = 0,
  stopping = false;
const pending = new Map<
  number,
  {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
    method: string;
  }
>();
const listeners = new Set<(message: Record<string, unknown>) => void>();
const stopped = new Set<() => void>();
export function subscribe(
  listener: (message: Record<string, unknown>) => void,
) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
let browserEvents: Promise<unknown> | null = null;
let diagnosticEvents: Promise<unknown> | null = null;
let browserBarrier: Promise<unknown> = Promise.resolve();
function transportFailure(message: string) {
  if (!stopping && typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent("calix:engine-error", { detail: message }));
}
function browserMessage(message: Record<string, unknown>) {
  if (message.event === "browser-collect") {
    const runId = String(message.runId);
    const peer = generation;
    void browserBarrier
      .then(() => {
        if (stopping || generation !== peer) return undefined;
        return invoke("campus_collect", {
          runId,
          cache: message.cache,
          ...(message.attendanceSync === true ? { attendanceSync: true } : {}),
        });
      })
      .then((payload) => {
        if (stopping || generation !== peer || payload === undefined) return;
        return rpc("browser.complete", { runId, payload });
      })
      .catch((error) => {
        if (stopping || generation !== peer) return;
        const text = String(error);
        return rpc("browser.failed", {
          runId,
          authentication: text.includes("AUTH_REQUIRED"),
          message: text.includes("AUTH_REQUIRED")
            ? "학교에 다시 로그인하세요."
            : `학교 일정 확인 실패: ${text.slice(0, 160)}`,
        }).catch(() => {});
      });
  }
  if (message.event === "browser-cancel")
    browserBarrier = browserBarrier
      .then(() => invoke("campus_cancel"))
      .catch(() => {});
}
function failAll(message: string) {
  for (const request of pending.values()) {
    clearTimeout(request.timer);
    request.reject(new Error(message));
  }
  pending.clear();
  child = null;
  starting = null;
  for (const resolve of stopped) resolve();
  stopped.clear();
}
// A WebView reload (including a dev-server full reload) replaces the JS
// owner without running the normal exit dialog. Flush the old sidecar
// through its existing quit path while IPC is still available. A window
// minimize or a cached page keeps its owner and the running clock.
function closeDetachedEngine(event: PageTransitionEvent) {
  if (event.persisted || stopping) return;
  stopping = true;
  if (!child) {
    // Ignore a late startup result just as we do after a failed connection.
    ++generation;
    return;
  }
  const quit = { id: ++sequence, method: "quit", params: { install: false } };
  void child.write(JSON.stringify(quit) + "\n").catch(() => {});
}

async function start() {
  if (starting) return starting;
  if (typeof window !== "undefined") window.addEventListener("pagehide", closeDetachedEngine);
  const current = ++generation;
  starting = (async () => {
    const debugOff = invoke("campus_debug", { enabled: false }).catch(() => {});
    if (!browserEvents)
      browserEvents = listen("campus:progress", (event) => {
        if (!stopping && child)
          void rpc(
            "browser.progress",
            event.payload as Record<string, unknown>,
          ).catch(() => {});
      }).catch(() => {
        browserEvents = null;
      });
    if (!diagnosticEvents)
      diagnosticEvents = listen("campus:diagnostic", (event) => {
        if (!stopping && child)
          void rpc(
            "diagnostics.record",
            event.payload as Record<string, unknown>,
          ).catch(() => {});
      }).catch(() => {
        diagnosticEvents = null;
      });
    const command = Command.sidecar("binaries/calix-engine");
    command.stdout.on("data", (line: string) => {
      if (current !== generation) return;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        return;
      }
      if (!message || typeof message !== "object" || Array.isArray(message))
        return;
      if (message.event) {
        browserMessage(message);
        for (const listener of listeners) {
          try {
            listener(message);
          } catch {
            /* Other subscribers still receive the event. */
          }
        }
        return;
      }
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error));
      else {
        if (request.method === "diagnostics.enable")
          void invoke("campus_debug", {
            enabled: message.result === true,
          }).catch(() => {});
        request.resolve(message.result);
      }
    });
    const failed = (message: string) => {
      if (current !== generation) return;
      transportFailure(message);
      generation++;
      failAll(message);
    };
    command.on("error", () => failed("일정 서비스 연결이 끊겼습니다."));
    command.on("close", () => failed("일정 서비스가 종료되었습니다."));
    // Start the sidecar while the WebView registers its event handlers.
    // No client request is written before both listeners are ready.
    const [spawned] = await Promise.all([command.spawn(), debugOff, browserEvents, diagnosticEvents]);
    if (current !== generation) {
      await spawned.kill().catch(() => {});
      throw new Error("일정 서비스를 시작하지 못했습니다.");
    }
    child = spawned;
  })().catch((error) => {
    if (current === generation) starting = null;
    transportFailure("Engine startup failed.");
    throw error;
  });
  return starting;
}
export function prepareEngine() {
  if (isTauri() && !stopping) void start().catch(() => {});
}
export async function rpc<T = unknown>(
  method: string,
  params: Record<string, unknown> = {},
  timeout = 120000,
): Promise<T> {
  if (stopping && method !== "quit") throw new Error("Calix 종료 중");
  const id = ++sequence;
  if (!isTauri()) {
    const response = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, method, params }),
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw new Error("일정 서비스에 연결하지 못했습니다.");
    const payload = await response.json();
    if (payload.error) throw new Error(payload.error);
    return payload.result;
  }
  await start();
  if (stopping && method !== "quit") throw new Error("Calix 종료 중");
  if (!child) throw new Error("일정 서비스를 시작하지 못했습니다.");
  if (pending.size >= 128)
    throw new Error("처리할 요청이 많습니다. 잠시 후 다시 시도하세요.");
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      if (!method.startsWith("diagnostics.")) transportFailure(`RPC timed out: ${method}`);
      reject(new Error("요청 시간이 초과됐습니다."));
    }, timeout);
    pending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
      timer,
      method,
    });
    child!
      .write(JSON.stringify({ id, method, params }) + "\n")
      .catch((error) => {
        pending.delete(id);
        clearTimeout(timer);
        if (!method.startsWith("diagnostics.")) transportFailure(`RPC write failed: ${method}`);
        reject(error);
      });
  });
}
export async function stopEngine(install = false) {
  stopping = true;
  if (isTauri()) await invoke("campus_cancel").catch(() => {});
  if (starting) {
    try {
      await starting;
    } catch (error) {
      stopping = false;
      throw error;
    }
  }
  if (!isTauri()) {
    try {
      await rpc("quit", { install });
    } catch (error) {
      stopping = false;
      throw error;
    }
    return;
  }
  if (!child) return;
  let timer: ReturnType<typeof setTimeout> | undefined,
    done: () => void = () => {};
  const closed = new Promise<void>((resolve, reject) => {
    done = () => {
      clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(() => {
      stopped.delete(done);
      reject(new Error("동기화 종료 대기 중…"));
    }, 20000);
    stopped.add(done);
  });
  // Observe both promises immediately, including a quit response racing process exit.
  try {
    await Promise.all([
      rpc("quit", { install }).catch((error) => {
        if (child) throw error;
      }),
      closed,
    ]);
  } catch (error) {
    stopping = false;
    throw error;
  } finally {
    clearTimeout(timer);
    stopped.delete(done);
  }
}

export async function settleCloud<T extends { state: string }>(view: T): Promise<T> {
  while (view.state === "busy") {
    await new Promise(resolve => window.setTimeout(resolve, 240));
    view = await rpc<T>("cloud.poll");
  }
  return view;
}
