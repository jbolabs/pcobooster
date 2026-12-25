/**
 * The part of Bun's S3 client `update-bucket.ts` uses. `@types/bun` would also replace the global
 * `fetch` type every script here shares.
 */
declare module "bun" {
  export class S3Client {
    constructor(options: {
      readonly endpoint: string;
      readonly bucket: string;
      readonly accessKeyId: string;
      readonly secretAccessKey: string;
      readonly region: string;
    });
    exists(key: string): Promise<boolean>;
    file(key: string): { text: () => Promise<string> };
    write(
      key: string,
      body: string | Uint8Array,
      options: { readonly type: string }
    ): Promise<number>;
  }
}
