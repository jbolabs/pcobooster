/**
 * Makes the certificate and profile GitHub signs iPhone builds with, on Jake's Mac. The private key
 * is created here and never shown; Apple's website only sees the request.
 *
 *   bun run ios:signing-keys request
 *       Creates a private key and the request file to upload at developer.apple.com.
 *   bun run ios:signing-keys store <distribution.cer> <profile.mobileprovision>
 *       Checks both downloads, saves them with the key in the Keychain scope `ios-signing`, and
 *       deletes the key file. `bun run ios:release-keys` then copies the scope to GitHub.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

import { writeKeychain } from "./keychain";

const APP_IDENTIFIER = "6C46GY4Z38.com.pcobooster.ios";
/** macOS's own OpenSSL: Apple's `security` cannot read the .p12 files newer versions write. */
const OPENSSL = "/usr/bin/openssl";

const openssl = (args: readonly string[], input?: string): void => {
  const result = spawnSync(OPENSSL, args, { encoding: "utf-8", input });
  if (result.status !== 0) {
    throw new Error(`openssl ${args[0]} failed: ${result.stderr.trim()}`);
  }
};

/** Creates the private key, readable only by this user, and the request made with it. */
export const createRequest = (keyFile: string, requestFile: string): void => {
  if (existsSync(keyFile)) {
    throw new Error(
      `${keyFile} already holds a key waiting for its certificate. Finish with "store", or delete it to start again.`
    );
  }
  mkdirSync(path.dirname(keyFile), { recursive: true, mode: 0o700 });
  writeFileSync(keyFile, "", { mode: 0o600 });
  openssl(["genrsa", "-out", keyFile, "2048"]);
  openssl([
    "req",
    "-new",
    "-key",
    keyFile,
    "-subj",
    "/CN=pcobooster GitHub builds",
    "-out",
    requestFile,
  ]);
};

/** Why builds signed with this certificate and profile would be refused, or null. */
export const profileProblem = (
  profile: Buffer,
  certificate: Buffer
): string | null => {
  // A profile is a signed envelope around a readable property list.
  const text = profile.toString("latin1").replaceAll(/\s/gu, "");
  if (!text.includes(`<string>${APP_IDENTIFIER}</string>`)) {
    return "This profile is not for com.pcobooster.ios.";
  }
  if (
    text.includes("<key>ProvisionedDevices</key>") ||
    text.includes("<key>get-task-allow</key><true/>")
  ) {
    return "This profile is not an App Store Connect profile.";
  }
  if (!text.includes(certificate.toString("base64"))) {
    return "This profile was made for another certificate. Edit it at developer.apple.com, choose the new one, and download it again.";
  }
  return null;
};

export interface SigningKeys {
  readonly IOS_CERTIFICATE_P12_BASE64: string;
  readonly IOS_CERTIFICATE_PASSWORD: string;
  readonly IOS_PROFILE_BASE64: string;
}

/** The values GitHub signs with, from Apple's two downloads and the key the request was made with. */
export const signingKeys = (
  keyFile: string,
  certificateFile: string,
  profileFile: string
): SigningKeys => {
  const certificate = readFileSync(certificateFile);
  const profile = readFileSync(profileFile);
  const problem = profileProblem(profile, certificate);
  if (problem !== null) {
    throw new Error(problem);
  }
  const work = mkdtempSync(path.join(tmpdir(), "pcob-signing-"));
  try {
    const pem = path.join(work, "certificate.pem");
    const p12 = path.join(work, "certificate.p12");
    const password = randomBytes(24).toString("hex");
    openssl(["x509", "-inform", "DER", "-in", certificateFile, "-out", pem]);
    // Fails when the certificate was not made from this key's request.
    openssl(
      [
        "pkcs12",
        "-export",
        "-inkey",
        keyFile,
        "-in",
        pem,
        "-out",
        p12,
        "-passout",
        "stdin",
      ],
      `${password}\n`
    );
    return {
      IOS_CERTIFICATE_P12_BASE64: readFileSync(p12).toString("base64"),
      IOS_CERTIFICATE_PASSWORD: password,
      IOS_PROFILE_BASE64: profile.toString("base64"),
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
};

const main = async (): Promise<void> => {
  const keyFile = path.join(
    homedir(),
    "Library/Application Support/pcobooster/ios-signing.key"
  );
  const [command, certificate, profile] = process.argv.slice(2);
  if (command === "request") {
    const request = path.join(
      homedir(),
      "Downloads/pcobooster.certSigningRequest"
    );
    createRequest(keyFile, request);
    process.stdout.write(`Upload ${request} at developer.apple.com.\n`);
    return;
  }
  if (
    command === "store" &&
    certificate !== undefined &&
    profile !== undefined
  ) {
    await writeKeychain("ios-signing", {
      ...signingKeys(keyFile, certificate, profile),
    });
    rmSync(keyFile);
    process.stdout.write(
      "Saved in the Keychain. Next: bun run ios:release-keys\n"
    );
    return;
  }
  throw new Error(
    "Usage: bun run ios:signing-keys request | store <distribution.cer> <profile.mobileprovision>"
  );
};

if (import.meta.main) {
  await main();
}
