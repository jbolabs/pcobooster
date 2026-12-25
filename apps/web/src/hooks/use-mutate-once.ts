import type { MutateOptions, UseMutationResult } from "@tanstack/react-query";
import { useRef } from "react";

/**
 * `mutate` for something that must not be made twice, such as a plan. `isPending` changes only
 * on the next render, so a second press before it would send the same thing again.
 */
export const useMutateOnce = <Data, Failure, Variables, Context>(
  mutation: UseMutationResult<Data, Failure, Variables, Context>
) => {
  const sending = useRef(false);
  return (
    variables: Variables,
    options?: MutateOptions<Data, Failure, Variables, Context>
  ): void => {
    if (sending.current) {
      return;
    }
    sending.current = true;
    mutation.mutate(variables, {
      ...options,
      onSettled: (...settled) => {
        sending.current = false;
        options?.onSettled?.(...settled);
      },
    });
  };
};
