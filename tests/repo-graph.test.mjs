import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { sourceFingerprint, graphStatus } from "../scripts/repo-graph.mjs";

test("Detects edited, added, renamed and deleted source, including uncommitted files in paths with spaces", () => {
  const root = mkdtempSync(join(tmpdir(), "atelier graph "));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "graphify-out/\n.env\n");
    writeFileSync(join(root, "scene.ts"), "export const scene = 1;");
    execFileSync("git", ["add", "."], { cwd: root });
    const original = sourceFingerprint(root);
    writeFileSync(join(root, "photo.wgsl"), "@compute @workgroup_size(1) fn denoise() {}");
    assert.notEqual(sourceFingerprint(root), original);
    rmSync(join(root, "photo.wgsl"));
    assert.equal(sourceFingerprint(root), original);
    writeFileSync(join(root, ".env"), "ignored");
    mkdirSync(join(root, "graphify-out"));
    writeFileSync(join(root, "graphify-out/graph.json"), "{}");
    assert.equal(sourceFingerprint(root), original);
    writeFileSync(join(root, "scene.ts"), "export const scene = 2;");
    assert.notEqual(sourceFingerprint(root), original);
    writeFileSync(join(root, "scene.ts"), "export const scene = 1;");
    writeFileSync(join(root, "added.ts"), "export const added = 1;");
    assert.notEqual(sourceFingerprint(root), original);
    rmSync(join(root, "added.ts"));
    renameSync(join(root, "scene.ts"), join(root, "renamed.ts"));
    assert.notEqual(sourceFingerprint(root), original);
    rmSync(join(root, "renamed.ts"));
    assert.notEqual(sourceFingerprint(root), original);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Missing or altered graphs cannot be reported as current", () => {
  const root = mkdtempSync(join(tmpdir(), "atelier graph "));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    writeFileSync(join(root, ".gitignore"), "graphify-out/\n");
    writeFileSync(join(root, "scene.ts"), "export const scene = 1;");
    assert.equal(graphStatus(root).state, "missing");
    mkdirSync(join(root, "graphify-out"));
    const graph = join(root, "graphify-out/graph.json");
    writeFileSync(graph, "{}");
    writeFileSync(
      join(root, "graphify-out/atelier-stamp.json"),
      JSON.stringify({
        fingerprint: sourceFingerprint(root),
        graphHash: createHash("sha256")
          .update(readFileSync(graph))
          .digest("hex"),
        stats: {},
      }),
    );
    assert.equal(graphStatus(root).state, "fresh");
    writeFileSync(graph, '{"nodes":[]}');
    assert.equal(graphStatus(root).state, "stale");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
