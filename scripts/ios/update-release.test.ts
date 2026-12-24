import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { testServer } from "@pcobooster/api/testing/server";
import { Effect } from "effect";
import { describe, expect, it, onTestFinished } from "vitest";

import { POSTHOG_PROJECT_KEY } from "../../apps/mobile/scripts/release/release-rules";
import {
  signerFromPem,
  verifierFromPublicKey,
} from "../../apps/mobile/scripts/updates/update-signing";
import { serveHttpForTest } from "../../apps/server/src/test-http";
import {
  giveEveryone,
  giveTesters,
  prepare,
  rollBack,
  throughWorker,
} from "./update-release";
import type { UpdateReleaseDependencies } from "./update-release";

const HEAD = "1".repeat(40);
const RUNTIME = "26d8f75d228029e1bf0e5b295511ca1b76c3f825";
const BUILD = {
  version: "1.0.0",
  build: 386,
  revision: "a".repeat(40),
  runtimeVersion: RUNTIME,
};
const BUNDLE = Buffer.concat([
  Buffer.from("c61fbc03c103191f", "hex"),
  Buffer.from(`bytecode ${POSTHOG_PROJECT_KEY} ${HEAD}`),
]);

const failureOf = async (run: Promise<unknown>): Promise<string> => {
  try {
    await run;
    return "succeeded";
  } catch (error) {
    return error instanceof Error ? error.message : "failed";
  }
};

interface World {
  readonly served?: string;
  readonly runtimeVersion?: string;
  readonly changes?: readonly string[];
}

/** GitHub's jobs over an update bucket in memory that the real API Worker router serves. */
const world = (options: World = {}) => {
  const scratch = mkdtempSync(path.join(tmpdir(), "ios-update-"));
  onTestFinished(() => {
    rmSync(scratch, { recursive: true, force: true });
  });
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const sign = signerFromPem(
    privateKey.export({ type: "pkcs8", format: "pem" })
  );
  const objects = new Map<string, Uint8Array>();
  const readText = (key: string) => {
    const stored = objects.get(key);
    return Effect.succeed(
      stored === undefined ? null : new TextDecoder().decode(stored)
    );
  };
  const app = serveHttpForTest({
    server: testServer(),
    updates: {
      readText,
      readAsset: (key) => {
        const bytes = objects.get(key);
        return Effect.succeed(
          bytes === undefined
            ? null
            : {
                bytes: new Uint8Array(bytes),
                contentType: "application/octet-stream",
              }
        );
      },
    },
  });
  const asked = new Set<string>();
  const outputs = new Map<string, string>();
  const summaries: string[] = [];
  const since: string[] = [];
  const exported = path.join(scratch, "export");
  mkdirSync(exported, { recursive: true });
  let now = Date.parse("2026-12-24T20:00:00Z");
  const deps: UpdateReleaseDependencies = {
    steps: {
      run: () => {},
      output: (_command, args) =>
        JSON.stringify(
          args.includes("runtimeversion:resolve")
            ? { runtimeVersion: options.runtimeVersion ?? RUNTIME }
            : { name: "PCOBooster" }
        ),
      readExport: () => {
        writeFileSync(path.join(exported, "index.hbc"), BUNDLE);
        return {
          metadata: JSON.stringify({
            fileMetadata: { ios: { bundle: "index.hbc", assets: [] } },
          }),
          files: () => BUNDLE,
        };
      },
      now: () => {
        now += 60_000;
        return new Date(now);
      },
      log: () => {},
    },
    exported: () => path.join(exported, "index.hbc"),
    builds: [BUILD],
    servedRevision: async () => await Promise.resolve(options.served ?? HEAD),
    changesSince: (revision) => {
      since.push(revision);
      return options.changes ?? ["Print the plan brief from the phone (#1)"];
    },
    bucket: () => ({
      has: (key) => Effect.succeed(objects.has(key)),
      readText,
      put: (key, body) =>
        Effect.sync(() => {
          objects.set(key, Buffer.from(body));
        }),
    }),
    sign: () => sign,
    verify: verifierFromPublicKey(publicKey),
    fetch: throughWorker(async (input, init) => {
      const request = new Request(input, init);
      asked.add(new URL(request.url).host);
      return await app.fetch(request);
    }),
    summarize: (markdown) => {
      summaries.push(markdown);
    },
    output: (key, value) => {
      outputs.set(key, value);
    },
  };
  const directory = path.join(scratch, "update");
  const ask = async (extra: Record<string, string>) => {
    const response = await app.fetch(
      new Request("https://pcobooster.com/api/updates/manifest", {
        headers: {
          "expo-protocol-version": "1",
          "expo-platform": "ios",
          "expo-runtime-version": RUNTIME,
          ...extra,
        },
      })
    );
    const body = await response.text();
    const id = outputs.get("update-id") ?? "none";
    if (body.includes(`"id":"${id}"`)) {
      return "the update";
    }
    return body.includes("rollBackToEmbedded") ? "roll back" : "nothing";
  };
  /** What a phone of the build is told, as a tester and as anyone else. */
  const told = async () => ({
    testers: await ask({ "expo-extra-params": 'audience="testers"' }),
    everyone: await ask({}),
  });
  return {
    deps,
    directory,
    asked,
    summaries,
    since,
    told,
    prepare: async () => {
      await prepare(deps, { env: {}, revision: HEAD, directory });
    },
    promotion: () => ({
      updateId: outputs.get("update-id") ?? "",
      runtimeVersion: outputs.get("runtime-version") ?? "",
    }),
  };
};

describe("publishing an iPhone update from GitHub", () => {
  it("reaches nobody when prepared, testers next, and everyone last", async () => {
    const run = world();
    await run.prepare();
    const prepared = await run.told();
    await giveTesters(run.deps, { directory: run.directory });
    const tried = await run.told();
    await giveEveryone(run.deps, run.promotion());

    expect({
      prepared,
      tried,
      released: await run.told(),
      asked: [...run.asked],
      since: run.since,
      reaches: run.summaries[0]?.includes("for 1.0.0 (386)"),
      lists: run.summaries[0]?.includes(
        "- Print the plan brief from the phone (#1)"
      ),
    }).toStrictEqual({
      prepared: { testers: "nothing", everyone: "nothing" },
      tried: { testers: "the update", everyone: "nothing" },
      released: { testers: "the update", everyone: "the update" },
      asked: ["pcobooster-prod-web.jakebodea.workers.dev"],
      since: ["a".repeat(40)],
      reaches: true,
      lists: true,
    });
  });

  it("lists what is new since the update testers have", async () => {
    const run = world();
    await run.prepare();
    await giveTesters(run.deps, { directory: run.directory });
    await run.prepare();
    expect(run.since).toStrictEqual(["a".repeat(40), HEAD]);
  });

  it("refuses to prepare what no phone can take, what is not live yet, and what changes nothing", async () => {
    const native = world({ runtimeVersion: "0".repeat(40) });
    const early = world({ served: "2".repeat(40) });
    const same = world({ changes: [] });

    expect([
      await failureOf(native.prepare()),
      await failureOf(early.prepare()),
      await failureOf(same.prepare()),
    ]).toStrictEqual([
      "No released build can take this update: the native layer changed since 1.0.0 (386). Release a new build instead.",
      `Production serves ${"2".repeat(40)}, not ${HEAD}. Wait for main's deploy to finish, then start this again.`,
      "Nothing changed in the app since testers' last update.",
    ]);
  });
});

describe(rollBack, () => {
  it("sends everyone back, and stops the rolled-back update from being released again", async () => {
    const run = world();
    await run.prepare();
    await giveTesters(run.deps, { directory: run.directory });
    await giveEveryone(run.deps, run.promotion());
    await rollBack(run.deps, { audience: "everyone", build: 386 });
    const refused = await failureOf(giveEveryone(run.deps, run.promotion()));

    expect({ told: await run.told(), refused }).toStrictEqual({
      told: { testers: "roll back", everyone: "roll back" },
      refused: `Testers no longer have update ${run.promotion().updateId}. Nothing was changed.`,
    });
  });

  it("can send back testers alone", async () => {
    const run = world();
    await run.prepare();
    await giveTesters(run.deps, { directory: run.directory });
    await giveEveryone(run.deps, run.promotion());
    await rollBack(run.deps, { audience: "testers", build: 386 });
    await expect(run.told()).resolves.toStrictEqual({
      testers: "roll back",
      everyone: "the update",
    });
  });

  it("refuses a build that was never released, and one with no update", async () => {
    const run = world();
    expect([
      await failureOf(rollBack(run.deps, { audience: "everyone", build: 1 })),
      await failureOf(rollBack(run.deps, { audience: "everyone", build: 386 })),
    ]).toStrictEqual([
      "Build 1 is not a released build. Choose one of 1.0.0 (386).",
      "1.0.0 (386) has no update to roll back: its phones already run the JavaScript it shipped with.",
    ]);
  });
});
