/** The verified build the iPhone release tests pass around. */
import type { ArtifactIdentity } from "../../apps/mobile/scripts/release/signed-export";

export const SHA = "a".repeat(40);

const hex = (character: string): string => character.repeat(64);

export const identityFor = (build: number): ArtifactIdentity => ({
  bundleId: "com.pcobooster.ios",
  version: "0.1.0",
  build,
  sourceSha: SHA,
  archiveAppSha256: hex("1"),
  bundleSha256: hex("2"),
  ipaSha256: hex("3"),
  ipaFileName: "PCOBooster.ipa",
  dsymsSha256: hex("4"),
  dsyms: [
    {
      binary: "PCOBooster",
      uuid: "0A1B2C3D-0000-4000-8000-000000000001",
      archived: true,
      inIpaSymbols: true,
    },
  ],
  maps: {
    packagerSha256: hex("5"),
    composedSha256: hex("6"),
    provenanceSha256: hex("7"),
  },
  hermesEvidenceSha256: hex("8"),
  smokeEvidenceSha256: hex("9"),
  signing: { teamId: "6C46GY4Z38", authority: "Apple Distribution: Test" },
  manifestSha256: hex("b"),
});
