import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next")

const [major, minor] = process.versions.node.split(".").map(Number)
if (major < 22 || (major === 22 && minor < 5)) {
  console.error(`Cellar Book needs Node.js 22.5 or newer. This Mac is running ${process.version}.`)
  console.error("Install the Node.js 22 LTS tarball from https://nodejs.org and open a new Terminal window.")
  process.exit(1)
}

try {
  await import("node:sqlite")
} catch {
  console.error("This copy of Node.js has no built-in database. Install the official Node.js 22 LTS tarball and try again.")
  process.exit(1)
}

if (!fs.existsSync(nextBin)) {
  console.error("The app is not installed yet. In this folder, run: npm ci")
  process.exit(1)
}

function run(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [nextBin, ...args], { cwd: root, stdio: "inherit" })
    child.on("exit", (code) => {
      if (code === 0) resolve()
      else reject(new Error(`next ${args[0]} stopped (${code ?? "signal"})`))
    })
  })
}

if (!fs.existsSync(path.join(root, ".next", "BUILD_ID"))) {
  console.log("First start: preparing Cellar Book. This usually takes about a minute.")
  await run(["build"])
}

console.log("")
console.log("Cellar Book is starting.")
console.log("On this Mac, open http://127.0.0.1:3847")
for (const entries of Object.values(os.networkInterfaces())) {
  for (const entry of entries ?? []) {
    if (entry.family === "IPv4" && !entry.internal) {
      console.log(`On a phone using the same Wi-Fi, open http://${entry.address}:3847`)
    }
  }
}
console.log("Leave this window open. Press Control-C when you want to stop.")
console.log("")

await run(["start", "--hostname", "0.0.0.0", "--port", "3847"])
