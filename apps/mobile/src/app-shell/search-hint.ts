import { isPad } from "./is-pad";

/** A search field's hint. iPad's field shares the header with the tabs and fits only a short one. */
export const searchHint = (short: string, long: string): string =>
  isPad ? short : long;
