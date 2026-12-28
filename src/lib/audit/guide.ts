/** The long version of every issue. It is large, so the browser only loads it when an audit is shown. */

import guide from "./guide.json";

export interface Guide {
  why: string;
  /** Exactly when it counts as an issue here. */
  when: string;
  /** Code or an address, often wrong → right. */
  example: string;
  steps: string[];
  links: Array<[title: string, url: string]>;
}

const all = guide as unknown as Record<string, Guide>;
export const guideOf = (id: string): Guide => all[id];
