import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import JSZip from "jszip";
import { analyzeRepo } from "../lib/engine";
import { parseZip } from "../lib/parse";
import { rankFiles } from "../lib/rank";

const BRIEF = "Add rate-limit feedback to the API client";

async function bench<T>(name: string, iterations: number, run: () => T | Promise<T>) {
  const times: number[] = [];
  let result!: T;
  for (let i = -3; i < iterations; i++) {
    const start = performance.now();
    result = await run();
    if (i >= 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  const digest = createHash("sha256").update(JSON.stringify(result)).digest("hex").slice(0, 12);
  console.log(`${name}: median ${times[Math.floor(times.length / 2)].toFixed(2)} ms (${iterations} runs; result ${digest})`);
}

async function main() {
  await bench("Demo fixture analysis", 15, async () => {
    const { runtimeMs, ...result } = await analyzeRepo({ fixtureName: "demo-api-client", changeBrief: BRIEF });
    return result;
  });

  const zip = new JSZip();
  for (let i = 0; i < 200; i++) {
    const prev = (i + 199) % 200;
    const imports = Array.from({ length: 6 }, (_, j) => `client${prev}_${j}`);
    const exports = Array.from({ length: 6 }, (_, j) =>
      `export function client${i}_${j}() { return ${imports[j]}() || "rate limit feedback"; }`,
    );
    zip.file(`src/client${i}.ts`, [`import { ${imports.join(", ")} } from "./client${prev}";`, ...exports].join("\n"));
  }
  const archive = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const repo = { owner: "proofline", name: "generated", ref: "bench" };
  await bench("200-file parse (local ZIP)", 7, () => parseZip(archive, repo));
  const parsed = await parseZip(archive, repo);
  await bench("200-file ranking", 25, () => rankFiles(parsed, BRIEF));
  zip.file("src/extra.ts", "export const extra = 1;");
  const overLimit = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  await bench("201-file archive rejection", 15, () => parseZip(overLimit, repo).catch((err: Error) => err.message));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
