import { beforeEach, expect, test, vi } from "vitest";

const mock = vi.hoisted(() => ({
  commands: [] as any[],
  invoke: vi.fn(
    async (_command: string, _args?: unknown) => undefined as unknown,
  ),
  spawn: null as null | ((child: any) => Promise<any>),
}));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: mock.invoke,
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async () => () => {}),
}));
vi.mock("@tauri-apps/plugin-shell", () => ({
  Command: {
    sidecar: () => {
      const handlers: Record<string, Function> = {};
      const writes: string[] = [];
      const child = {
        write: vi.fn(async (value: string) => {
          writes.push(value);
        }),
        kill: vi.fn(async () => {}),
      };
      const command = {
        handlers,
        writes,
        child,
        stdout: {
          on: (_event: string, callback: Function) => {
            handlers.stdout = callback;
          },
        },
        on: (event: string, callback: Function) => {
          handlers[event] = callback;
        },
        spawn: vi.fn(() =>
          mock.spawn ? mock.spawn(child) : Promise.resolve(child),
        ),
      };
      mock.commands.push(command);
      return command;
    },
  },
}));

beforeEach(() => {
  vi.resetModules();
  mock.commands.length = 0;
  mock.spawn = null;
  mock.invoke.mockReset().mockResolvedValue(undefined);
});
async function boot() {
  const bridge = await import("./bridge");
  const request = bridge.rpc("bootstrap");
  await vi.waitFor(() => expect(mock.commands[0]?.writes.length).toBe(1));
  const command = mock.commands[0];
  const id = JSON.parse(command.writes[0]).id;
  command.handlers.stdout(JSON.stringify({ id, result: true }));
  await request;
  return { bridge, command };
}

test("shutdown does not let console polling respawn the engine", async () => {
  const { bridge, command } = await boot();
  const closing = bridge.stopEngine();
  await vi.waitFor(() => expect(command.writes.length).toBe(2));
  await expect(bridge.rpc("diagnostics.read")).rejects.toThrow("종료 중");
  const id = JSON.parse(command.writes[1]).id;
  command.handlers.stdout(JSON.stringify({ id, result: true }));
  command.handlers.close();
  await closing;
  await expect(bridge.rpc("bootstrap")).rejects.toThrow("종료 중");
  expect(mock.commands.length).toBe(1);
});

test("a delayed close from the old process cannot kill a new connection", async () => {
  const { bridge, command: old } = await boot();
  old.handlers.error();
  const request = bridge.rpc("bootstrap");
  await vi.waitFor(() => expect(mock.commands[1]?.writes.length).toBe(1));
  const current = mock.commands[1];
  old.handlers.close();
  const id = JSON.parse(current.writes[0]).id;
  current.handlers.stdout(JSON.stringify({ id, result: "new process" }));
  await expect(request).resolves.toBe("new process");
  current.handlers.close();
});

test("malformed messages and one failing subscriber do not block other responses", async () => {
  const { bridge, command } = await boot();
  const cleanup = bridge.subscribe(() => {
    throw Error("broken subscriber");
  });
  const healthy = vi.fn();
  const cleanupHealthy = bridge.subscribe(healthy);
  expect(() => command.handlers.stdout("null")).not.toThrow();
  expect(() => command.handlers.stdout("[]")).not.toThrow();
  command.handlers.stdout(JSON.stringify({ event: "sync-state", busy: false }));
  expect(healthy).toHaveBeenCalledOnce();
  cleanup();
  cleanupHealthy();
  command.handlers.close();
});

test("shutdown while startup is pending cannot dispatch an ordinary request", async () => {
  let finish: () => void = () => {};
  mock.spawn = (child) =>
    new Promise((resolve) => {
      finish = () => resolve(child);
    });
  const bridge = await import("./bridge");
  const request = bridge.rpc("bootstrap").catch((error) => error);
  await vi.waitFor(() => expect(mock.commands.length).toBe(1));
  const closing = bridge.stopEngine();
  finish();
  expect(((await request) as Error).message).toContain("종료 중");
  const command = mock.commands[0];
  await vi.waitFor(() => expect(command.writes.length).toBe(1));
  const row = JSON.parse(command.writes[0]);
  expect(row.method).toBe("quit");
  command.handlers.stdout(JSON.stringify({ id: row.id, result: true }));
  command.handlers.close();
  await closing;
});

test("a child arriving after startup failure is stopped without affecting its replacement", async () => {
  let finish: () => void = () => {};
  mock.spawn = (child) =>
    new Promise((resolve) => {
      finish = () => resolve(child);
    });
  const bridge = await import("./bridge");
  const oldRequest = bridge.rpc("bootstrap").catch((error) => error);
  await vi.waitFor(() => expect(mock.commands.length).toBe(1));
  const old = mock.commands[0];
  old.handlers.error();
  mock.spawn = null;
  const currentRequest = bridge.rpc("bootstrap");
  await vi.waitFor(() => expect(mock.commands[1]?.writes.length).toBe(1));
  finish();
  expect(await oldRequest).toBeInstanceOf(Error);
  expect(old.child.kill).toHaveBeenCalledOnce();
  const current = mock.commands[1];
  current.handlers.stdout(
    JSON.stringify({ id: JSON.parse(current.writes[0]).id, result: true }),
  );
  await expect(currentRequest).resolves.toBe(true);
  current.handlers.close();
});

test("collection uses native WebView2 and forwards only the snapshot result", async () => {
  const { bridge, command } = await boot();
  const payload = { transport: "webview2", owner: "7", results: [] };
  mock.invoke.mockResolvedValueOnce(payload);
  command.handlers.stdout(
    JSON.stringify({ event: "browser-collect", runId: "a".repeat(32) }),
  );
  await vi.waitFor(() => expect(command.writes.length).toBe(2));
  const row = JSON.parse(command.writes[1]);
  expect(mock.invoke).toHaveBeenCalledWith("campus_collect", {
    runId: "a".repeat(32),
  });
  expect(row.method).toBe("browser.complete");
  expect(row.params.payload).toEqual(payload);
  command.handlers.stdout(JSON.stringify({ id: row.id, result: true }));
  command.handlers.close();
});

test("a stale browser result cannot restart a failed backend", async () => {
  const { bridge, command } = await boot();
  let complete: (value: unknown) => void = () => {};
  mock.invoke.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  command.handlers.stdout(
    JSON.stringify({ event: "browser-collect", runId: "a".repeat(32) }),
  );
  command.handlers.error();
  complete({ transport: "webview2" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(mock.commands.length).toBe(1);
  expect(command.writes.length).toBe(1);
});

test("forced collection waits for native cancellation to finish", async () => {
  const { command } = await boot();
  let cancelled: () => void = () => {};
  mock.invoke.mockImplementation((name: string) =>
    name === "campus_cancel"
      ? new Promise<void>((resolve) => {
          cancelled = resolve;
        })
      : Promise.resolve(undefined),
  );
  command.handlers.stdout(
    JSON.stringify({ event: "browser-cancel", runId: "a".repeat(32) }),
  );
  command.handlers.stdout(
    JSON.stringify({ event: "browser-collect", runId: "b".repeat(32) }),
  );
  await vi.waitFor(() =>
    expect(mock.invoke).toHaveBeenCalledWith("campus_cancel"),
  );
  expect(mock.invoke).not.toHaveBeenCalledWith(
    "campus_collect",
    expect.anything(),
  );
  cancelled();
  await vi.waitFor(() =>
    expect(mock.invoke).toHaveBeenCalledWith("campus_collect", {
      runId: "b".repeat(32),
    }),
  );
  command.handlers.close();
});

test("warmup and bootstrap share a single process and await event setup", async () => {
  const bridge = await import("./bridge");
  let ready!: () => void;
  mock.invoke.mockImplementationOnce(() => new Promise<void>(resolve => { ready = resolve; }));
  bridge.prepareEngine();
  const snapshot = bridge.rpc("bootstrap");
  await vi.waitFor(() => expect(mock.commands[0]?.spawn).toHaveBeenCalledTimes(1));
  const command = mock.commands[0];
  expect(command.writes).toHaveLength(0);
  ready();
  await vi.waitFor(() => expect(command.writes).toHaveLength(1));
  command.handlers.stdout(JSON.stringify({ id: JSON.parse(command.writes[0]).id, result: 123 }));
  expect(await snapshot).toEqual(123);
  expect(mock.commands).toHaveLength(1);
});

function hiddenPage(persisted = false) {
  return Object.assign(new Event("pagehide"), { persisted });
}

test("a cached page retains the engine, a replaced page quits exactly once", async () => {
  const view = new EventTarget();
  vi.stubGlobal("window", view);
  try {
    const { bridge, command } = await boot();
    view.dispatchEvent(hiddenPage(true));
    view.dispatchEvent(new Event("visibilitychange"));
    expect(command.writes).toHaveLength(1);
    view.dispatchEvent(hiddenPage());
    view.dispatchEvent(hiddenPage());
    expect(command.writes).toHaveLength(2);
    expect(JSON.parse(command.writes[1])).toMatchObject({
      method: "quit", params: { install: false },
    });
    command.handlers.close();
    await expect(bridge.rpc("bootstrap")).rejects.toThrow("종료 중");
    expect(mock.commands).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("a page closing during startup cannot leave its late sidecar alive", async () => {
  const view = new EventTarget();
  vi.stubGlobal("window", view);
  try {
    let resolveSpawn!: () => void;
    mock.spawn = (child: unknown) => new Promise(resolve => {
      resolveSpawn = () => resolve(child);
    });
    const bridge = await import("./bridge");
    bridge.prepareEngine();
    await vi.waitFor(() => expect(resolveSpawn).toBeTypeOf("function"));
    const command = mock.commands[0];
    view.dispatchEvent(hiddenPage());
    resolveSpawn();
    await vi.waitFor(() => expect(command.child.kill).toHaveBeenCalledOnce());
    expect(command.writes).toHaveLength(0);
    await expect(bridge.rpc("bootstrap")).rejects.toThrow("종료 중");
  } finally {
    vi.unstubAllGlobals();
  }
});

test("page replacement during a normal shutdown keeps the original quit", async () => {
  const view = new EventTarget();
  vi.stubGlobal("window", view);
  try {
    const { bridge, command } = await boot();
    const closing = bridge.stopEngine(true);
    view.dispatchEvent(hiddenPage());
    await vi.waitFor(() => expect(command.writes.length).toBe(2));
    const quit = JSON.parse(command.writes[1]);
    expect(quit).toMatchObject({ method: "quit", params: { install: true } });
    command.handlers.stdout(JSON.stringify({ id: quit.id, result: true }));
    command.handlers.close();
    await closing;
    expect(command.writes).toHaveLength(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
