/**
 * Restricted local workspace access.
 *
 * Every operation is confined to one configured directory. Absolute paths,
 * traversal segments and symlinks are rejected; no shell or host-wide access
 * is exposed.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type { AutomatonTool } from "../types.js";

const MAX_FILE_BYTES = 1024 * 1024;
const MAX_LIST_ENTRIES = 200;

function expandHome(value: string): string {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) {
    return path.join(os.homedir(), value.slice(2));
  }
  return value;
}

function resolveWorkspaceRoot(rootPath: string): string {
  const root = path.resolve(expandHome(rootPath));
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  if (fs.lstatSync(root).isSymbolicLink()) {
    throw new Error("The configured workspace root cannot be a symbolic link.");
  }
  fs.chmodSync(root, 0o700);
  return fs.realpathSync(root);
}

export function resolveWorkspacePath(rootPath: string, relativePath: string): string {
  if (!relativePath || typeof relativePath !== "string") {
    throw new Error("A workspace-relative path is required.");
  }
  if (path.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath) || path.win32.parse(relativePath).root) {
    throw new Error("Absolute paths are not allowed in the local workspace.");
  }
  const segments = relativePath.split(/[\\/]+/);
  if (segments.some((segment) => segment === ".." || segment === ".")) {
    throw new Error("Path traversal is not allowed in the local workspace.");
  }

  const rootReal = resolveWorkspaceRoot(rootPath);
  const target = path.resolve(rootReal, ...segments);
  const relative = path.relative(rootReal, target);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    if (!relative) return rootReal;
    throw new Error("Resolved path escapes the local workspace.");
  }

  let current = rootReal;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) {
        throw new Error("Symbolic links are not allowed in the local workspace.");
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      break;
    }
  }
  return target;
}

function listWorkspace(rootPath: string, relativePath = "."): string[] {
  const directory = relativePath === "." ? resolveWorkspaceRoot(rootPath) : resolveWorkspacePath(rootPath, relativePath);
  if (!fs.existsSync(directory)) return [];
  if (!fs.statSync(directory).isDirectory()) throw new Error("Workspace path is not a directory.");
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.slice(0, MAX_LIST_ENTRIES).map((entry) =>
    `${entry.isDirectory() ? "[DIR] " : "[FILE] "}${entry.name}`,
  );
}

export function createLocalWorkspaceTools(rootPath: string): AutomatonTool[] {
  return [
    {
      name: "workspace_list_files",
      description: "List files and folders inside the restricted local workspace. Does not access other folders.",
      category: "workspace",
      riskLevel: "safe",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Workspace-relative folder path; defaults to root." } },
      },
      execute: async (args) => {
        const relative = typeof args.path === "string" && args.path.length > 0 ? args.path : ".";
        const entries = listWorkspace(rootPath, relative);
        return entries.length ? entries.join("\n") : "Workspace folder is empty.";
      },
    },
    {
      name: "workspace_read_file",
      description: "Read a UTF-8 text file inside the restricted local workspace (maximum 1 MiB).",
      category: "workspace",
      riskLevel: "safe",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Workspace-relative file path." } },
        required: ["path"],
      },
      execute: async (args) => {
        const target = resolveWorkspacePath(rootPath, String(args.path || ""));
        const stat = fs.statSync(target);
        if (!stat.isFile()) throw new Error("Workspace path is not a file.");
        if (stat.size > MAX_FILE_BYTES) throw new Error("File exceeds the 1 MiB workspace read limit.");
        return fs.readFileSync(target, "utf8");
      },
    },
    {
      name: "workspace_write_file",
      description: "Create or replace a UTF-8 text file inside the restricted local workspace (maximum 1 MiB). No shell access is provided.",
      category: "workspace",
      riskLevel: "caution",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Workspace-relative file path." },
          content: { type: "string", description: "UTF-8 file content." },
        },
        required: ["path", "content"],
      },
      execute: async (args) => {
        const target = resolveWorkspacePath(rootPath, String(args.path || ""));
        const content = String(args.content ?? "");
        if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
          throw new Error("File exceeds the 1 MiB workspace write limit.");
        }
        fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
        fs.writeFileSync(target, content, { encoding: "utf8", mode: 0o600 });
        fs.chmodSync(target, 0o600);
        return `Saved ${path.relative(path.resolve(expandHome(rootPath)), target)} (${Buffer.byteLength(content, "utf8")} bytes).`;
      },
    },
  ];
}
