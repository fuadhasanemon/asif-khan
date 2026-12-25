/**
 * The only statuses a publication can have. The schema, the admin choices and
 * the TypeScript types all come from this list. No imports: the admin forms
 * load it in the browser.
 */
export const PUB_STATUSES = ["Accepted", "Under review", "Being revised", "In preparation"] as const

export type PubStatus = (typeof PUB_STATUSES)[number]
