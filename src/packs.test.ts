import { describe, expect, it } from "vitest";
import { type Card, type GameState, type PackId, type Weapon, abilityOf, canFlee, canUseAbility, canUseWeapon, createDeck, durability, fillRoom, flee, interact, kindOf, newGame, partings, resolve, roomValue, traitOf, useAbility } from "./game";
import { PACKS, isPack } from "./packs";

const c = (id: string): Card => (id.startsWith("JK") ? { id, kind: "joker" } : { id, kind: "suited", rank: id.slice(0, -1) as never, suit: id.slice(-1) as never, set: "sunken" });
/** Deal this room, with these cards next in the deck. */
const deal = (room: string[], deck: string[] = ["2♥", "3♥", "4♥", "2♦"], extra: Partial<GameState> = {}): GameState =>
  fillRoom({ ...newGame("t", "sunken"), deck: [...room, ...deck].map(c), room: [], rooms: 0, health: 20, trapped: false, dry: false, triggers: [], log: [], ...extra }, false);
const idx = (g: GameState, id: string) => g.room.findIndex((rc) => rc.card.id === id);
const val = (g: GameState, id: string) => roomValue(g.room[idx(g, id)]);
const act = (g: GameState, id: string, armed = false) => interact(g, idx(g, id), armed);
const holding = (value: number, extra: Partial<Weapon> = {}): Partial<GameState> => ({ weapon: { card: c(`${value}♦`), label: `${value}♦`, value, lastFought: null, set: "sunken", ...extra } });
const names = (g: GameState) => g.triggers.map((t) => t.name);

describe.each(Object.keys(PACKS) as PackId[])("the %s pack is complete", (id) => {
  const pack = PACKS[id];
  const deck = createDeck(id);
  const foes = deck.filter((x) => x.kind === "suited" && "♠♣".includes(x.suit));
  it("has 26 bad guys and 9 weapons, each with its own ability", () => {
    expect(isPack(id)).toBe(true);
    expect(Object.keys(pack.foes).sort()).toEqual(foes.map((x) => x.id).sort());
    expect(Object.keys(pack.weapons)).toHaveLength(9);
    const all = [...Object.values(pack.foes), ...Object.values(pack.weapons)].map((x) => x.ability.name);
    expect(new Set(all).size).toBe(35);
  });
  it("makes half the bad guys weak to something and half resist it, one of each per pair", () => {
    for (let i = 0; i < 13; i++) expect([foes[i], foes[i + 13]].map((card) => traitOf({ card })!.kind).sort()).toEqual(["resists", "weak"]);
    expect(Object.values(pack.foes).some((f) => f.trait.type === "holy")).toBe(false);
  });
  it("has one holy weapon, the strongest, and every ability does something", () => {
    expect(Object.entries(pack.weapons).filter(([, w]) => w.type === "holy").map(([v]) => v)).toEqual(["10"]);
    for (const { ability: a } of Object.values(pack.foes)) expect(!!(a.go || a.twist || a.save)).toBe(true);
    for (const { ability: a } of Object.values(pack.weapons)) {
      expect(!!a.use).toBe(!a.charge);
      if (a.can) expect(a.idle).toBeTruthy();
    }
  });
  it("plays whole games without breaking a rule", () => {
    let r = 11;
    const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
    for (let g = 0; g < 250; g++) {
      let s = newGame(`${id}-${g}`, id);
      for (let i = 0; i < 400 && s.status === "playing"; i++) {
        const k = Math.floor(rnd() * s.room.length);
        const armed = rnd() < 0.7 && canUseWeapon(s, s.room[k]);
        const roll = rnd();
        const peek = resolve(s, k, armed);
        const next = roll < 0.1 && canFlee(s) ? flee(s) : roll < 0.25 && canUseAbility(s) ? useAbility(s) : interact(s, k, armed);
        if (roll >= 0.25 && next.rooms === s.rooms) expect(next.health).toBe(peek.health);
        s = rnd() < 0.5 && next.status === "playing" ? { ...next, health: Math.min(20, next.health + 5) } : next;
        expect(s.health).toBeGreaterThanOrEqual(0);
        expect(s.health).toBeLessThanOrEqual(20);
        const everywhere = [...s.deck, ...s.discard, ...s.room.map((rc) => rc.card), ...(s.weapon ? [s.weapon.card] : [])].flatMap((x) => (x.kind === "joker" && x.fused ? [x.id, x.fused.id] : [x.id]));
        expect(new Set(everywhere).size).toBe(46);
        expect(everywhere).toHaveLength(46);
        for (const rc of s.room) expect(roomValue(rc)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("the same seed deals the same cards in every stronghold", () => {
  it("only the faces differ", () => {
    expect(newGame("x", "sunken").deck.map((x) => x.id)).toEqual(newGame("x").deck.map((x) => x.id));
    expect(abilityOf({ card: c("2♠") })!.name).toBe("Squawk");
  });
});

describe("sunken monsters", () => {
  it("Ghost Parrot: a potion rouses the others, not itself", () => {
    const g = act(deal(["2♠", "9♠", "5♥", "4♦"], undefined, { health: 10 }), "5♥");
    expect([val(g, "2♠"), val(g, "9♠")]).toEqual([2, 10]);
  });
  it("Hermit Crab: hides when you take a weapon", () => expect(val(act(deal(["2♣", "9♠", "5♥", "4♦"]), "4♦"), "2♣")).toBe(0));
  it("Bone Swabbie: potions heal 2 more after you fight it", () => expect(val(act(deal(["3♠", "9♠", "5♥", "4♦"]), "3♠"), "5♥")).toBe(7));
  it("Pufferfish: grows with anything you do, even pouring a potion out", () => {
    let g = act(deal(["3♣", "9♠", "5♥", "6♥"], undefined, { health: 5 }), "5♥");
    expect(val(g, "3♣")).toBe(4);
    g = act(g, "6♥");
    expect([val(g, "3♣"), g.health]).toEqual([5, 10]);
  });
  it("Barrel Ghost: left for last, it chews your weapon", () => {
    let g = deal(["4♠", "2♣", "5♥", "6♥"], ["7♥", "8♥", "9♥", "K♠"], holding(9));
    for (const id of ["2♣", "5♥", "6♥"]) g = act(g, id);
    expect(durability(g.weapon!)).toBe(12);
  });
  it("Jellyfish: stings bare hands only", () => {
    const g = deal(["4♣", "9♠", "5♥", "6♥"], undefined, holding(3));
    expect([act(g, "4♣").health, act(g, "4♣", true).health]).toEqual([14, 17]); // resists the belaying pin: 4 - 1
  });
  it("Drowned Deckhand: fleeing costs 2, and the button can say so without dealing", () => {
    const g = deal(["5♠", "9♠", "5♥", "6♥"], ["8♠", "2♥", "3♥", "4♥"]);
    expect(partings(g).state.health).toBe(18);
    expect(flee(g).health).toBe(15); // and the gunner in the next room takes 3 more
  });
  it("Moray Eel: 3 more damage only when fought first", () => {
    const g = deal(["5♣", "2♣", "5♥", "6♥"]);
    expect([act(g, "5♣").health, act(act(g, "2♣"), "5♣").health]).toEqual([12, 13]);
  });
  it("Lantern Wisp: left for last, heals 2", () => {
    let g = deal(["6♠", "2♣", "3♠", "4♦"], undefined, { health: 15 });
    for (const id of ["2♣", "3♠", "4♦"]) g = act(g, id);
    expect(g.health).toBe(12);
  });
  it("Snapping Turtle: doesn't wear your weapon", () => expect(act(deal(["6♣", "2♣", "5♥", "6♥"], undefined, holding(9, { lastFought: 12 })), "6♣", true).weapon!.lastFought).toBe(12));
  it("Skeleton Buccaneer: 2 less damage from a weapon fight", () => {
    const g = deal(["7♠", "2♣", "5♥", "6♥"], undefined, holding(4));
    expect([act(g, "7♠").health, act(g, "7♠", true).health]).toEqual([13, 19]);
  });
  it("Piranha Shoal: +1 for each other bad guy", () => expect(val(deal(["7♣", "2♣", "3♠", "6♥"]), "7♣")).toBe(9));
  it("Cursed Gunner: 3 health when dealt, never the last one", () => {
    expect(deal(["8♠", "2♣", "3♠", "6♥"]).health).toBe(17);
    expect(deal(["8♠", "2♣", "3♠", "6♥"], undefined, { health: 2 }).health).toBe(1);
    expect(deal(["8♠", "2♣", "3♠", "6♥"], undefined, { health: 1 })).toMatchObject({ health: 1, triggers: [], status: "playing" });
  });
  it("Cursed Gunner: a preview doesn't give away that he's next", () => {
    const g = act(act(deal(["2♣", "3♠", "4♦", "6♥"], ["8♠", "9♥", "8♥", "7♥"]), "4♦"), "2♣");
    expect(resolve(g, idx(g, "3♠")).health).toBe(g.health - 3);
    expect(act(g, "3♠").health).toBe(g.health - 6);
  });
  it("Swordfish: 3 more damage once two cards are done", () => {
    const g = act(act(deal(["8♣", "2♥", "3♥", "4♦"]), "2♥"), "3♥");
    expect(act(g, "8♣").health).toBe(9);
    expect(act(deal(["8♣", "2♥", "3♥", "4♦"]), "8♣").health).toBe(12);
  });
  it("Sea Hag: no healing in the next room, then it's over", () => {
    let g = deal(["9♠", "2♥", "3♥", "4♦"], ["5♥", "6♥", "7♥", "8♥", "9♥", "10♥"], { health: 10 });
    for (const id of ["2♥", "3♥", "4♦"]) g = act(g, id);
    expect([g.potionUsed, g.dry]).toEqual([true, false]);
    for (const id of ["5♥", "6♥", "7♥"]) g = act(g, id);
    expect([g.health, g.potionUsed, g.dry]).toEqual([12, true, false]); // the hag was left for last again
    expect(act(g, "9♠").health).toBe(3);
  });
  it("Ink Octopus: wears your weapon when you fight someone else with it", () => {
    const g = deal(["9♣", "8♣", "2♥", "3♥"], ["2♠", "4♥", "5♥", "6♥"], holding(9));
    expect(durability(act(g, "8♣", true).weapon!)).toBe(5);
    expect(durability(act(g, "8♣").weapon!)).toBe(15);
  });
  it("Siren: fleeing her costs your weapon", () => {
    const g = flee(deal(["10♠", "8♣", "2♥", "3♥"], undefined, holding(9)));
    expect(g.weapon).toBeNull();
    expect(names(g)).toContain("Siren song");
  });
  it("Hammerhead: follows you out, but a mimic of it doesn't", () => {
    const g = flee(deal(["10♣", "8♣", "2♥", "3♥"], ["4♥", "5♥", "6♥", "7♥"]));
    expect(g.room.map((rc) => rc.card.id)).toEqual(["10♣", "4♥", "5♥", "6♥"]);
    expect(g.deck.map((x) => x.id)).toEqual(["7♥", "8♣", "2♥", "3♥"]);
    const m = flee(deal(["JK1", "8♣", "2♥", "3♥"], ["10♣", "5♥", "6♥", "7♥"]));
    expect(m.room).toHaveLength(4);
    expect(names(m)).not.toContain("Blood scent");
  });
  it("Quartermaster: +3 if you're unarmed", () => {
    expect(val(deal(["J♠", "8♣", "2♥", "3♥"]), "J♠")).toBe(14);
    expect(val(deal(["J♠", "8♣", "2♥", "3♥"], undefined, holding(2)), "J♠")).toBe(11);
  });
  it("Sea Serpent: +2 if you have 10 health or less", () => expect([11, 10].map((health) => val(deal(["J♣", "8♣", "2♥", "3♥"], undefined, { health }), "J♣"))).toEqual([11, 13]));
  it("Corsair Queen: beating her weakens the others", () => expect(val(act(deal(["Q♠", "8♣", "2♥", "3♥"]), "Q♠"), "8♣")).toBe(7));
  it("Coral Queen: costs at least 3 health", () => {
    const g = deal(["Q♣", "8♣", "2♥", "3♥"], undefined, { ...holding(10), health: 15 });
    expect([act(g, "Q♣", true).health, act(g, "Q♣").health]).toEqual([12, 3]);
  });
  it("Dread Admiral: a weapon taken in front of him drops to 9", () => expect(durability(act(deal(["K♠", "8♣", "5♦", "3♥"]), "5♦").weapon!)).toBe(9));
  it("Kraken: 1 more for each bad guy still here", () => {
    const g = deal(["K♣", "8♣", "2♣", "3♥"]);
    expect([act(g, "K♣").health, act(act(g, "2♣"), "K♣").health]).toEqual([5, 4]);
  });
  it("Ferryman: 3 less damage when you're hurt", () => expect([11, 10].map((health) => act(deal(["A♠", "8♣", "2♥", "3♥"], undefined, { health, ...holding(9) }), "A♠", true).health)).toEqual([6, 8]));
  it("Leviathan: left for last, 4 less damage", () => {
    let g = deal(["A♣", "2♥", "3♥", "4♦"]);
    for (const id of ["2♥", "3♥", "4♦"]) g = act(g, id);
    expect(val(g, "A♣")).toBe(11);
  });
});

describe("sunken weapons", () => {
  const ready = (v: number, room: string[], extra: Partial<GameState> = {}, worn: Partial<Weapon> = {}) => useAbility(deal(room, ["2♠", "4♥", "5♥", "6♥"], { ...holding(v, worn), ...extra }));
  it("Dirk: 6 more power, once", () => {
    const g = act(ready(2, ["9♠", "8♣", "2♥", "3♥"]), "9♠", true);
    expect(g.health).toBe(19);
    expect(canUseAbility(g)).toBe(false);
  });
  it("Belaying pin: potions heal again", () => {
    const g = act(deal(["9♠", "8♣", "2♥", "3♥"], undefined, { ...holding(3), health: 10 }), "2♥");
    expect(canUseAbility(deal(["9♠", "8♣", "2♥", "3♥"], undefined, holding(3)))).toBe(false);
    expect(act(useAbility(g), "3♥").health).toBe(15);
  });
  it("Boat hook: 3 off the strongest", () => {
    const g = ready(4, ["9♠", "8♣", "2♥", "3♥"]);
    expect([val(g, "9♠"), val(g, "8♣")]).toEqual([6, 8]);
  });
  it("Harpoon: good as new after the hit", () => expect(act(ready(5, ["8♠", "9♠", "2♥", "3♥"]), "8♠", true).weapon).toMatchObject({ lastFought: null, abilityUsed: true, charged: false }));
  it("Cutlass: half damage, rounded down", () => expect(act(ready(6, ["J♠", "8♣", "2♥", "3♥"]), "J♠", true).health).toBe(18));
  it("Anchor: ignores durability, resistance and abilities", () => {
    const g = ready(7, ["K♠", "K♣", "2♥", "3♥"], {}, { lastFought: 3 });
    expect(canUseWeapon(g, g.room[0])).toBe(true);
    expect(act(g, "K♠", true).health).toBe(14);
    expect(act(g, "K♣", true).health).toBe(14); // no help from its friends
    expect(act(g, "K♠", true).weapon!.lastFought).toBe(3);
  });
  it("Blunderbuss: double power, then 5 durability", () => {
    const g = act(ready(8, ["A♣", "9♠", "2♥", "3♥"]), "A♣", true);
    expect([g.health, durability(g.weapon!)]).toEqual([20, 5]);
  });
  it("Cannon: spare power carries on to the next one", () => {
    const g = act(ready(9, ["4♠", "8♣", "3♠", "3♥"]), "4♠", true);
    expect([val(g, "8♣"), val(g, "3♠")]).toEqual([3, 3]);
  });
  it("Trident: heals 2 for each bad guy, and it's the holy one", () => {
    const g = ready(10, ["4♠", "8♣", "3♠", "3♥"], { health: 10 });
    expect(g.health).toBe(16);
    expect(kindOf(g.weapon!).type).toBe("holy");
  });
  it("a weapon taken from a mimic belongs to this stronghold too", () => {
    const g = deal(["JK1", "8♣", "2♥", "3♥"], ["7♦", "5♥", "6♥", "7♥"]);
    expect(kindOf(act(g, "JK1").weapon!).ability.name).toBe("Keelhaul");
  });
});
