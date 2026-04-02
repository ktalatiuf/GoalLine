export async function register() {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? "GET";
    console.log(`[API] ${method} ${url}`);
    const start = Date.now();
    const res = await originalFetch(input, init);
    console.log(`[API] ${method} ${url} → ${res.status} (${Date.now() - start}ms)`);
    return res;
  };
}
