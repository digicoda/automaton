import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveWorkspacePath, createLocalWorkspaceTools } from "./local-workspace.js";

const roots: string[] = [];
function makeRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "automaton-workspace-"));
  roots.push(root);
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

describe("restricted local workspace", () => {
  it("resolves ordinary relative paths under the configured root", () => {
    const root = makeRoot();
    expect(resolveWorkspacePath(root, "project/readme.md")).toBe(path.join(root, "project", "readme.md"));
  });

  it("rejects traversal and absolute paths", () => {
    const root = makeRoot();
    expect(() => resolveWorkspacePath(root, "../outside.txt")).toThrow(/traversal/);
    expect(() => resolveWorkspacePath(root, path.resolve(root, "outside.txt"))).toThrow(/Absolute paths/);
    expect(() => resolveWorkspacePath(root, "C:\\Windows\\system.ini")).toThrow(/Absolute paths/);
    expect(() => resolveWorkspacePath(root, "C:secret.txt")).toThrow(/Absolute paths/);
  });

  it("rejects a symlink as the workspace root", () => {
    const root = makeRoot();
    const parent = makeRoot();
    const link = path.join(parent, "workspace-link");
    fs.symlinkSync(root, link, "dir");
    expect(() => resolveWorkspacePath(link, "file.txt")).toThrow(/workspace root cannot be a symbolic link/);
  });

  it("rejects symlink escapes", () => {
    const root = makeRoot();
    const outside = makeRoot();
    fs.symlinkSync(outside, path.join(root, "link"), "dir");
    expect(() => resolveWorkspacePath(root, "link/secret.txt")).toThrow(/Symbolic links/);
  });

  it("writes and reads files only inside the configured workspace", async () => {
    const root = makeRoot();
    const tools = createLocalWorkspaceTools(root);
    const write = tools.find((tool) => tool.name === "workspace_write_file")!;
    const read = tools.find((tool) => tool.name === "workspace_read_file")!;
    await write.execute({ path: "notes/hello.txt", content: "hello local world" }, {} as any);
    await expect(read.execute({ path: "notes/hello.txt" }, {} as any)).resolves.toBe("hello local world");
    expect(fs.existsSync(path.join(root, "notes", "hello.txt"))).toBe(true);
  });

  it("exposes only restricted list, read and write tools", () => {
    const root = makeRoot();
    const tools = createLocalWorkspaceTools(root);
    expect(tools.map((tool) => tool.name)).toEqual([
      "workspace_list_files",
      "workspace_read_file",
      "workspace_write_file",
    ]);
  });
});
