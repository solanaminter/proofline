import JSZip from "jszip";
import { expect, it, vi } from "vitest";
import { parseZip } from "../parse";

it("rejects too many supported entries before reading their contents", async () => {
  const zip = new JSZip();
  for (let i = 0; i < 201; i++) zip.file(`src/file${i}.ts`, "export const value = 1;");
  zip.file("node_modules/dependency/index.js", "");
  zip.file("README.md", "");
  const read = vi.spyOn(zip.files["src/file0.ts"], "async");
  const load = vi.spyOn(JSZip, "loadAsync").mockResolvedValue(zip);
  try {
    await expect(parseZip(Buffer.alloc(0), { owner: "proofline", name: "test", ref: "test" })).rejects.toMatchObject({
      kind: "too-large",
      message: "repo has 201 source files (cap 200)",
    });
    expect(read).not.toHaveBeenCalled();
  } finally {
    load.mockRestore();
  }
});
