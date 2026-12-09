// Runs the API server (:3001, tsx watch) and Vite client (:3000, HMR) together.
// Usage: npm run dev
import { spawn } from "node:child_process";

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

const services = [
  { name: "api", color: "\x1b[36m", args: ["run", "dev:server"] },
  { name: "web", color: "\x1b[32m", args: ["run", "dev:client"] },
];

const RESET = "\x1b[0m";
const children = [];
let shuttingDown = false;

function pipeWithPrefix(stream, prefix, target) {
  let buffer = "";
  stream.setEncoding("utf8");
  stream.on("data", chunk => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffer) target.write(`${prefix} ${buffer}\n`);
  });
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.pid && !child.killed) {
      try {
        // Kill entire process group on POSIX so tsx/vite children don't linger
        if (process.platform !== "win32") process.kill(-child.pid, "SIGTERM");
        else child.kill("SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 200);
}

for (const svc of services) {
  const child = spawn(npmCmd, svc.args, {
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
    env: process.env,
  });
  children.push(child);

  const prefix = `${svc.color}[${svc.name}]${RESET}`;
  pipeWithPrefix(child.stdout, prefix, process.stdout);
  pipeWithPrefix(child.stderr, prefix, process.stderr);

  child.on("exit", (code, signal) => {
    if (!shuttingDown) {
      console.error(`${prefix} exited (${signal ?? code ?? 0})`);
      shutdown(code ?? 1);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
