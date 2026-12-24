import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it, onTestFinished } from "vitest";

import {
  deliveryId,
  makeAltoolUploader,
  runIdentityFromEnv,
  withPrivateKeyFile,
} from "../apps/mobile/scripts/release/ci-adapters";
import type { CommandResult } from "../apps/mobile/scripts/release/signed-export";
import { sha256 } from "../apps/mobile/scripts/source-maps";
import { SHA, identityFor } from "./testing/ios-release-fixtures";

const KEY = { keyId: "KEY123", issuerId: "issuer", privateKey: "PEM" };
const IPA_BYTES = "signed ipa";
const MANIFEST_BYTES = "manifest";
const DISPATCH = {
  GITHUB_ACTIONS: "true",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_REF: "refs/heads/main",
  GITHUB_RUN_ID: "1001",
  GITHUB_RUN_ATTEMPT: "2",
  GITHUB_SHA: SHA,
};

const uploader = (result: CommandResult) => {
  const out = mkdtempSync(path.join(tmpdir(), "pcob-upload-"));
  onTestFinished(() => {
    rmSync(out, { recursive: true, force: true });
  });
  mkdirSync(path.join(out, "export"));
  writeFileSync(path.join(out, "export/PCOBooster.ipa"), IPA_BYTES);
  writeFileSync(path.join(out, "release-manifest.json"), MANIFEST_BYTES);
  const identity = {
    ...identityFor(373),
    ipaSha256: sha256(IPA_BYTES),
    manifestSha256: sha256(MANIFEST_BYTES),
  };
  const calls: string[][] = [];
  const keyReads = { count: 0 };
  const upload = makeAltoolUploader({
    run: (command, args) => {
      const p8 = args[args.indexOf("--p8-file-path") + 1] ?? "";
      calls.push([
        command,
        ...args,
        existsSync(p8) ? "key-present" : "key-missing",
      ]);
      return result;
    },
    key: {
      ...KEY,
      get privateKey() {
        keyReads.count += 1;
        return KEY.privateKey;
      },
    },
    appId: "6753000000",
    out,
  });
  return { out, calls, upload, identity, keyReads };
};

describe("the uploader", () => {
  it("reads a GitHub Actions dispatch on main", () => {
    expect(runIdentityFromEnv(DISPATCH)).toStrictEqual({
      id: "1001",
      attempt: 2,
      sha: SHA,
    });
  });

  it.each([
    { GITHUB_EVENT_NAME: "push" },
    { GITHUB_REF: "refs/heads/feature" },
    { GITHUB_ACTIONS: "1" },
    { GITHUB_SHA: "HEAD" },
  ])("refuses anything else (%j)", (change) => {
    expect(() => runIdentityFromEnv({ ...DISPATCH, ...change })).toThrow(
      "workflow_dispatch run on main"
    );
  });

  it("keeps the uploader's key in an owner-only file, removed afterwards", () => {
    const modes = withPrivateKeyFile(KEY, (file) => ({
      file,
      mode: statSync(file).mode % 0o1000,
      folder: statSync(path.dirname(file)).mode % 0o1000,
      contents: readFileSync(file, "utf-8"),
    }));
    expect(modes).toMatchObject({
      mode: 0o600,
      folder: 0o700,
      contents: "PEM",
    });
    expect(existsSync(path.dirname(modes.file))).toBeFalsy();
  });

  it("removes the uploader's key when the upload throws", () => {
    let seen = "";
    expect(() =>
      withPrivateKeyFile(KEY, (file) => {
        seen = file;
        throw new Error("uploader crashed");
      })
    ).toThrow("uploader crashed");
    expect(existsSync(path.dirname(seen))).toBeFalsy();
  });

  it("removes the uploader's key when the upload is interrupted", () => {
    const adapters = path.join(
      import.meta.dirname,
      "../apps/mobile/scripts/release/ci-adapters.ts"
    );
    const script = `
      import { spawnSync } from "node:child_process";
      import { withPrivateKeyFile } from ${JSON.stringify(adapters)};
      withPrivateKeyFile({ keyId: "K", issuerId: "I", privateKey: "PEM" }, (file) => {
        console.log(file);
        spawnSync("sh", ["-c", \`kill -INT \${process.pid}; sleep 1\`]);
      });
    `;
    const result = spawnSync("bun", ["-e", script], { encoding: "utf-8" });
    const file = result.stdout.trim();
    // Without a listener, the interrupt would end the process before any cleanup ran.
    expect(file).toMatch(/AuthKey_K\.p8$/u);
    expect(existsSync(path.dirname(file))).toBeFalsy();
  });

  it("makes one altool call of the verified IPA and returns its delivery id", async () => {
    const { calls, out, upload, identity } = uploader({
      status: 0,
      stdout:
        '{"success-message":"No errors uploading","delivery-uuid":"0a1b2c3d-0000-4000-8000-000000000001"}',
      stderr: "",
    });
    await expect(upload(identity)).resolves.toMatchObject({
      deliveryId: "0a1b2c3d-0000-4000-8000-000000000001",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain(path.join(out, "export/PCOBooster.ipa"));
    expect(calls[0]?.at(-1)).toBe("key-present");
  });

  it("names the app and build to altool, which --upload-package requires", async () => {
    const { calls, upload, identity } = uploader({
      status: 0,
      stdout: "{}",
      stderr: "",
    });
    await upload(identity);
    const call = calls[0] ?? [];
    const flag = (name: string) => call[call.indexOf(name) + 1];
    expect(
      [
        "--apple-id",
        "--bundle-id",
        "--bundle-version",
        "--bundle-short-version-string",
      ].map(flag)
    ).toStrictEqual([
      "6753000000",
      identity.bundleId,
      String(identity.build),
      identity.version,
    ]);
  });

  it.each([
    ["IPA", "export/PCOBooster.ipa"],
    ["manifest", "release-manifest.json"],
  ])(
    "refuses a retained %s changed since verification, before the key or altool",
    async (_, file) => {
      const { calls, out, upload, identity, keyReads } = uploader({
        status: 0,
        stdout: "{}",
        stderr: "",
      });
      writeFileSync(path.join(out, file), "swapped");
      await expect(upload(identity)).rejects.toThrow(
        "changed since verification; nothing was uploaded"
      );
      expect(calls).toStrictEqual([]);
      expect(keyReads.count).toBe(0);
      expect(existsSync(path.join(out, "upload-output.txt"))).toBeFalsy();
    }
  );

  it("treats an error that exited zero as a failed upload", async () => {
    const zero = uploader({
      status: 0,
      stdout: '{"product-errors":[{"code":409}]}',
      stderr: "",
    });
    await expect(zero.upload(zero.identity)).rejects.toThrow("altool exited 0");
    const logged = uploader({
      status: 0,
      stdout: "",
      stderr: "ERROR: The upload did not finish.",
    });
    await expect(logged.upload(logged.identity)).rejects.toThrow(
      "altool exited 0"
    );
    expect(deliveryId("no id here")).toBeNull();
  });

  it("accepts an upload altool says succeeded, whatever else it logged", async () => {
    const accepted = uploader({
      status: 0,
      stdout:
        "UPLOAD SUCCEEDED with no errors\nDelivery UUID: 70d5f5a8-613f-4060-a2eb-ea5e5d0679b1",
      stderr: "ERROR: Could not read the resume file.",
    });
    const receipt = await accepted.upload(accepted.identity);
    expect(receipt.deliveryId).toBe("70d5f5a8-613f-4060-a2eb-ea5e5d0679b1");
  });

  it("treats a failed exit as a failed upload and retains its output", async () => {
    const failed = uploader({ status: 1, stdout: "", stderr: "network" });
    await expect(failed.upload(failed.identity)).rejects.toThrow(
      "altool exited 1"
    );
    expect(
      readFileSync(path.join(failed.out, "upload-output.txt"), "utf-8")
    ).toContain("network");
  });
});
