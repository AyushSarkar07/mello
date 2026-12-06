/**
 * How long Mello keeps things. One place, so the clean-up job and the words shown to
 * creators always agree.
 */
const DAY = 24 * 3600_000;

export const RETENTION = {
  /** A file in storage that no gift uses (an upload abandoned halfway). */
  strayFileDays: 1,
  /** A gift started but never written: just answers, no gift. */
  neverWrittenDays: 14,
  /** A written gift that was never published, since its last change. */
  unpublishedDays: 90,
  /** A published gift nobody has opened: videos and music go, each video keeps its still. */
  idleMediaDays: 2 * 365,
  /** A published gift nobody has opened: the whole gift goes. */
  idleGiftDays: 3 * 365,
  /** The hashed network address used for the hourly creation limit. */
  creatorKeyDays: 1,
  /** Opening the gift (or the studio) moves the clock forward at most this often. */
  openedResolutionHours: 12,
} as const;

export const daysAgo = (days: number, now = Date.now()) => new Date(now - days * DAY).toISOString();

/** True when a gift's "last opened" time is stale enough to be worth writing again. */
export function shouldMarkOpened(lastOpenedAt: string | null | undefined, now = Date.now()) {
  return !lastOpenedAt || now - new Date(lastOpenedAt).getTime() > RETENTION.openedResolutionHours * 3600_000;
}
