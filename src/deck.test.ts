import { describe, expect, it } from "vitest";
import { createDeck, deal, shuffle } from "./deck";

describe("deck", () => {
  it("has 52 unique cards", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => c.rank + c.suit)).size).toBe(52);
  });

  it("shuffle keeps every card", () => {
    const deck = createDeck();
    const shuffled = shuffle(deck);
    expect(shuffled).toHaveLength(52);
    expect(new Set(shuffled.map((c) => c.rank + c.suit)).size).toBe(52);
  });

  it("deal takes cards off the top", () => {
    const { hand, rest } = deal(createDeck(), 5);
    expect(hand).toHaveLength(5);
    expect(rest).toHaveLength(47);
  });

  it("refuses to over-deal", () => {
    expect(() => deal(createDeck().slice(0, 3), 5)).toThrow();
  });
});
