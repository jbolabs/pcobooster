import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it, onTestFinished } from "vitest";

import { createRequest, signingKeys } from "./ios-signing-keys";

const openssl = (args: readonly string[]): string => {
  const result = spawnSync("/usr/bin/openssl", args, { encoding: "utf-8" });
  if (result.status !== 0) {
    throw new Error(result.stderr);
  }
  return result.stdout;
};

/** Stands in for Apple: signs the request and hands back the two downloads. */
const downloads = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pcob-signing-test-"));
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const file = (name: string) => path.join(dir, name);
  const key = file("key/signing.key");
  createRequest(key, file("signing.csr"));
  openssl([
    "x509",
    "-req",
    "-in",
    file("signing.csr"),
    "-signkey",
    key,
    "-days",
    "2",
    "-outform",
    "DER",
    "-out",
    file("distribution.cer"),
  ]);
  const writeProfile = (app: string, extra = "") => {
    const certificate = readFileSync(file("distribution.cer"))
      .toString("base64")
      .replaceAll(/.{60}/gu, "$&\n\t\t");
    writeFileSync(
      file("app.mobileprovision"),
      `\u0030\u0082envelope<plist><dict>${extra}
<key>DeveloperCertificates</key><array><data>${certificate}</data></array>
<key>application-identifier</key>
<string>${app}</string></dict></plist>`,
      "latin1"
    );
  };
  writeProfile("6C46GY4Z38.com.pcobooster.ios");
  return { file, key, writeProfile };
};

describe("the iPhone signing keys", () => {
  it("packs the certificate with the private key that asked for it", () => {
    const { file, key } = downloads();
    expect(statSync(key).mode % 0o1000).toBe(0o600);
    const keys = signingKeys(
      key,
      file("distribution.cer"),
      file("app.mobileprovision")
    );
    const p12 = file("opened.p12");
    writeFileSync(p12, Buffer.from(keys.IOS_CERTIFICATE_P12_BASE64, "base64"));
    const opened = openssl([
      "pkcs12",
      "-in",
      p12,
      "-nodes",
      "-passin",
      `pass:${keys.IOS_CERTIFICATE_PASSWORD}`,
    ]);
    expect(opened).toContain("BEGIN CERTIFICATE");
    expect(opened).toContain("PRIVATE KEY");
    expect(Buffer.from(keys.IOS_PROFILE_BASE64, "base64")).toStrictEqual(
      readFileSync(file("app.mobileprovision"))
    );
  });

  it("refuses a certificate made from another key's request", () => {
    const { file } = downloads();
    const other = downloads();
    expect(() =>
      signingKeys(
        other.key,
        file("distribution.cer"),
        file("app.mobileprovision")
      )
    ).toThrow("openssl pkcs12 failed");
  });

  it("refuses a profile for another app, for test devices, or for another certificate", () => {
    const { file, key, writeProfile } = downloads();
    const pack = () =>
      signingKeys(key, file("distribution.cer"), file("app.mobileprovision"));
    writeProfile("6C46GY4Z38.com.example.other");
    expect(pack).toThrow("not for com.pcobooster.ios");
    writeProfile(
      "6C46GY4Z38.com.pcobooster.ios",
      "<key>ProvisionedDevices</key><array/>"
    );
    expect(pack).toThrow("not an App Store Connect profile");
    const other = downloads();
    expect(() =>
      signingKeys(
        key,
        file("distribution.cer"),
        other.file("app.mobileprovision")
      )
    ).toThrow("made for another certificate");
  });

  it("never replaces a key still waiting for its certificate", () => {
    const { file, key } = downloads();
    const before = readFileSync(key, "utf-8");
    expect(() => {
      createRequest(key, file("again.csr"));
    }).toThrow("already holds a key");
    expect(readFileSync(key, "utf-8")).toBe(before);
  });
});
