// What a stronghold (expansion pack) has to say about its monsters and weapons.
import type { DamageType, GameState, PackId, RoomCard, Trait, Weapon } from "../cards";

/**
 * When a monster's ability goes off:
 * dealt = it arrives in a room, fought = you fight it, watching = you do something else while it's in the room,
 * last = it's the card left over that follows you, fled = you flee the room it's in.
 */
export type When = "dealt" | "fought" | "watching" | "last" | "fled";

/** What you just did to another card. "pour" = a potion that couldn't heal you. */
export type Did = "fight" | "drink" | "pour" | "arm";

/** The new state and a line for the log, or null if nothing happens this time. */
export type Effect = [state: GameState, what: string] | null;

export interface MonsterAbility {
  name: string;
  when: When;
  text: string;
  /** What it does. For "fought", this comes after a fight you survived. `used` is the weapon you fought with. */
  go?(state: GameState, me: RoomCard, act?: { did: Did; used: Weapon | null }): Effect;
  /** "Fought" only: hits harder or softer than its value. */
  twist?(state: GameState, me: RoomCard, used: Weapon | null): { by: number; what: string } | null;
  /** "Fought" only: changes the damage at the last moment. */
  save?(state: GameState, damage: number): [damage: number, what: string] | null;
  /** "Fled" only: it comes with you. */
  follows?: true;
  /** "Fled" only: what fleeing costs, for the button, when it isn't health. */
  cost?: string;
}

export interface WeaponAbility {
  name: string;
  /** A charge is spent by your next fight with the weapon. The rest happen at once. */
  charge: boolean;
  text: string;
  /** Can it be used now? Always, if left out. `idle` says why not. */
  can?(state: GameState): boolean;
  idle?: string;
  /** Not a charge: what it does at once. */
  use?(state: GameState): [state: GameState, what: string];
  /** Using it takes you out of the room. */
  flees?: true;

  // A charge changes the next hit:
  power?(power: number): number;
  hitsAnything?: true; // durability doesn't matter
  wearless?: true; // the hit doesn't wear the weapon
  unresisted?: true; // resistance doesn't matter
  hushes?: true; // the bad guy's own ability doesn't go off
  halves?: true; // you take half damage
  /** After the hit, before the bad guy's ability. */
  hit?(state: GameState, foe: RoomCard, used: Weapon): Effect;
  /** After the hit and the bad guy's ability, if you still have the weapon. */
  after?(state: GameState, foe: RoomCard, used: Weapon): Effect;
}

export interface WeaponKind {
  type: DamageType;
  ability: WeaponAbility;
}

export interface Pack {
  id: PackId;
  name: string;
  /** One line for the menu. */
  blurb: string;
  /** Start of the story, on the title screen. */
  pitch: string;
  /** By card, like "7♠". */
  foes: Record<string, { trait: Trait; ability: MonsterAbility }>;
  /** By power, 2 to 10. */
  weapons: Record<number, WeaponKind>;
}
