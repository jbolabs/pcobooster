import {
  QueryClient,
  QueryObserver,
  onlineManager,
} from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";

import { isWaiting } from "@/lib/is-waiting";

const watch = (enabled: boolean) => {
  const client = new QueryClient();
  // Mounted, as in the app, so a read waiting for the connection resumes.
  client.mount();
  const observer = new QueryObserver(client, {
    queryKey: ["songs"],
    queryFn: async () => await Promise.resolve(["Amazing Grace"]),
    enabled,
  });
  const answered = Promise.withResolvers<boolean>();
  const unsubscribe = observer.subscribe((result) => {
    if (result.data !== undefined) {
      answered.resolve(isWaiting(result));
    }
  });
  const stop = () => {
    unsubscribe();
    client.unmount();
  };
  return { observer, stop, answered: answered.promise };
};

describe(isWaiting, () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("waits offline until the connection returns with an answer", async () => {
    onlineManager.setOnline(false);
    const { observer, stop, answered } = watch(true);
    expect(isWaiting(observer.getCurrentResult())).toBeTruthy();
    onlineManager.setOnline(true);
    await expect(answered).resolves.toBeFalsy();
    stop();
  });

  it("does not wait for a read nobody asked for", () => {
    const { observer, stop } = watch(false);
    expect(isWaiting(observer.getCurrentResult())).toBeFalsy();
    stop();
  });
});
