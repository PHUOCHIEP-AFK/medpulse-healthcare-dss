import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const children = new Set();
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
function start(args) {
  const child = spawn(process.execPath, args, { cwd: root, stdio: "inherit" });
  children.add(child);
  child.on("error", (error) => { console.error(error.message); stop(1); });
  child.on("exit", (code) => { children.delete(child); stop(code ?? 1); });
  return child;
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
async function apiReady() {
  try {
    const response = await fetch("http://127.0.0.1:3001/api/health", { signal: AbortSignal.timeout(2000) });
    const data = await response.json();
    return response.ok && data.apiVersion === 3;
  } catch { return false; }
}
if (!(await apiReady())) {
  start(["--env-file=sql-server-api/.env", "sql-server-api/server.cjs"]);
  let ready = false;
  for (let attempt = 0; attempt < 30 && !stopping; attempt++) {
    if (await apiReady()) { ready = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!ready) {
    console.error("API chưa sẵn sàng. Kiểm tra SQL Server và sql-server-api/.env.");
    stop(1);
  }
} else console.log("Đang sử dụng API SQL Server tại 127.0.0.1:3001.");
if (!stopping) start(["scripts/run-framework.mjs", "dev", ...process.argv.slice(2)]);
