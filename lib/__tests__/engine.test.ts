import JSZip from "jszip";
import { expect, it, vi } from "vitest";
import { analyzeRepo } from "../engine";
import * as parser from "../parse";

async function archive(file: string) {
  return new JSZip().file(file, "export const value = 1;").generateAsync({ type: "uint8array" });
}

it("shares parses for the same archive but fetches HEAD and ranks for every brief", async () => {
  let bytes = await archive("first.ts");
  const fetchArchive = vi.fn(async () => new Response(new Uint8Array(bytes)));
  vi.stubGlobal("fetch", fetchArchive);
  const parse = vi.spyOn(parser, "parseZip");
  try {
    const repoUrl = "proofline/cache-test";
    const [first, second] = await Promise.all([
      analyzeRepo({ repoUrl, changeBrief: "change first" }),
      analyzeRepo({ repoUrl, changeBrief: "change other" }),
    ]);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(first.nodes[0].score).toBeGreaterThan(second.nodes[0].score);
    expect(first.limits).not.toBe(second.limits);

    bytes = await archive("updated.ts");
    const updated = await analyzeRepo({ repoUrl, changeBrief: "change first" });
    expect(updated.nodes[0].path).toBe("updated.ts");
    expect(parse).toHaveBeenCalledTimes(2);
    expect(fetchArchive).toHaveBeenCalledTimes(3);
  } finally {
    parse.mockRestore();
    vi.unstubAllGlobals();
  }
});
