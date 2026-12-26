/** What a request did to one plan: saved it, with an id when it answers one; nothing; or failed. */
export type PlanAnswer = { readonly id?: string } | Error | null;

/** Sends a plan's part of a request; null when nothing was sent or it changed nothing. */
export type SendPart<Part> = (
  part: Part
) => Promise<{ readonly id?: string } | null>;

const answered = (answer: PlanAnswer) => {
  if (answer instanceof Error) {
    throw answer;
  }
  return answer;
};

/**
 * One request that changes two plans. It goes out once both plans' queues reach it, and never
 * when either drops out first. Each plan hears only what happened to it.
 */
export class JointRequest<First, Second> {
  private readonly first = Promise.withResolvers<First | null>();
  private readonly second = Promise.withResolvers<Second | null>();
  private readonly answer: Promise<readonly [PlanAnswer, PlanAnswer]>;

  constructor(
    send: (
      first: First,
      second: Second
    ) => Promise<readonly [PlanAnswer, PlanAnswer]>
  ) {
    this.answer = (async () => {
      const [first, second] = await Promise.all([
        this.first.promise,
        this.second.promise,
      ]);
      return first === null || second === null
        ? [null, null]
        : await send(first, second);
    })();
  }

  readonly sendFirst: SendPart<First> = async (part) => {
    this.first.resolve(part);
    const [answer] = await this.answer;
    return answered(answer);
  };

  readonly sendSecond: SendPart<Second> = async (part) => {
    this.second.resolve(part);
    const [, answer] = await this.answer;
    return answered(answer);
  };

  /** Lets the other plan go on when one never got as far as sending. */
  close(): void {
    this.first.resolve(null);
    this.second.resolve(null);
  }
}
