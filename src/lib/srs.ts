/** Spaced repetition with FSRS via ts-fsrs (BRIEF.md 8). One card per letter, word or phrase. */
import { createEmptyCard, fsrs, Rating, type Card } from "ts-fsrs";

const scheduler = fsrs({ enable_fuzz: false });

export type StoredCard = Omit<Card, "due" | "last_review"> & { due: string; last_review?: string };

export function newCard(now = new Date()): Card {
  return createEmptyCard(now);
}

export function toStored(c: Card): StoredCard {
  return { ...c, due: c.due.toISOString(), last_review: c.last_review ? c.last_review.toISOString() : undefined };
}

export function fromStored(s: StoredCard): Card {
  return { ...s, due: new Date(s.due), last_review: s.last_review ? new Date(s.last_review) : undefined } as Card;
}

/** Correct answers rate Good, mistakes rate Again, so mistakes come back sooner. */
export function review(card: Card, correct: boolean, now = new Date()): Card {
  return scheduler.next(card, now, correct ? Rating.Good : Rating.Again).card;
}

export function isDue(card: Card, now = new Date()): boolean {
  return card.due.getTime() <= now.getTime();
}
