/**
 * Reads what testers send through TestFlight, with an App Store Connect key limited to the
 * Developer role. It polls instead of using Apple's webhook, which carries only an ID, needs the
 * same key to read the feedback, and is reported not to fire for external testers.
 * https://developer.apple.com/documentation/appstoreconnectapi/beta-feedback-screenshot-submissions
 */
import type { TestFlightFeedback } from "@pcobooster/api/modules/feedback/feedback-report";
import { Schema } from "effect";

const API = "https://api.appstoreconnect.apple.com";
/** `com.pcobooster.ios`. */
const APP_ID = "6818445756";
const REQUEST_TIMEOUT_MS = 15_000;
/** Apple accepts tokens that live at most 20 minutes. */
const TOKEN_LIFETIME_S = 600;
const NEWEST = "50";
const PEM_LINES = /-----[^-]+-----|\s/gu;

export interface AppStoreConnectKey {
  readonly keyId: string;
  readonly issuerId: string;
  /** The `.p8` file, base64-encoded. */
  readonly privateKeyBase64: string;
}

const optionalText = Schema.optional(Schema.NullOr(Schema.String));
const submissionsSchema = Schema.Struct({
  data: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      attributes: Schema.Struct({
        createdDate: Schema.String,
        comment: optionalText,
        deviceModel: optionalText,
        osVersion: optionalText,
      }),
      relationships: Schema.optional(
        Schema.Struct({
          build: Schema.optional(
            Schema.Struct({
              data: Schema.optional(
                Schema.NullOr(Schema.Struct({ id: Schema.String }))
              ),
            })
          ),
        })
      ),
    })
  ),
  included: Schema.optional(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        attributes: Schema.optional(Schema.Struct({ version: optionalText })),
      })
    )
  ),
});
const decodeSubmissions = Schema.decodeUnknownSync(submissionsSchema);

const base64url = (json: string): string =>
  Buffer.from(json).toString("base64url");

/** An ES256 App Store Connect token. */
const createToken = async (
  key: AppStoreConnectKey,
  now: Date
): Promise<string> => {
  const pem = Buffer.from(key.privateKeyBase64, "base64").toString("utf-8");
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    Buffer.from(pem.replaceAll(PEM_LINES, ""), "base64"),
    algorithm,
    false,
    ["sign"]
  );
  const issuedAt = Math.floor(now.getTime() / 1000);
  const header = { alg: "ES256", kid: key.keyId, typ: "JWT" };
  const claims = {
    iss: key.issuerId,
    iat: issuedAt,
    exp: issuedAt + TOKEN_LIFETIME_S,
    aud: "appstoreconnect-v1",
  };
  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    Buffer.from(unsigned)
  );
  return `${unsigned}.${Buffer.from(signature).toString("base64url")}`;
};

/** The newest screenshot and crash reports. */
export const recentTestFlightFeedback = async ({
  key,
  fetch: send,
  now,
}: {
  readonly key: AppStoreConnectKey;
  readonly fetch: typeof globalThis.fetch;
  readonly now: Date;
}): Promise<readonly TestFlightFeedback[]> => {
  const token = await createToken(key, now);
  const list = async (
    kind: TestFlightFeedback["kind"]
  ): Promise<TestFlightFeedback[]> => {
    const type =
      kind === "crash"
        ? "betaFeedbackCrashSubmissions"
        : "betaFeedbackScreenshotSubmissions";
    // Named fields leave the tester's email address and screenshots in App Store Connect.
    const query = new URLSearchParams({
      sort: "-createdDate",
      limit: NEWEST,
      include: "build",
      "fields[builds]": "version",
      [`fields[${type}]`]: "createdDate,comment,deviceModel,osVersion,build",
    });
    const response = await send(
      `${API}/v1/apps/${APP_ID}/${type}?${query.toString()}`,
      {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }
    );
    if (!response.ok) {
      throw new Error(`App Store Connect answered ${response.status}`);
    }
    const page = decodeSubmissions(await response.json());
    return page.data.map(({ id, attributes, relationships }) => {
      const buildId = relationships?.build?.data?.id;
      const build = page.included?.find((resource) => resource.id === buildId);
      return {
        id,
        kind,
        createdAt: new Date(attributes.createdDate),
        comment: attributes.comment ?? null,
        deviceModel: attributes.deviceModel ?? null,
        osVersion: attributes.osVersion ?? null,
        build: build?.attributes?.version ?? null,
      };
    });
  };
  const lists = await Promise.all([list("screenshot"), list("crash")]);
  return lists.flat();
};
