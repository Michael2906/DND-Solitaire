// What each monster and weapon can do: names and card text. The effects themselves are in game.ts.

/**
 * When a monster's ability goes off:
 * dealt = it arrives in a room, fought = you fight it, watching = you do something else while it's in the room,
 * last = it's the card left over that follows you, fled = you flee the room it's in.
 */
export type When = "dealt" | "fought" | "watching" | "last" | "fled";

export interface MonsterAbility {
  name: string;
  when: When;
  text: string;
}

export const MONSTER_ABILITIES: Record<string, MonsterAbility> = {
  "2♠": { name: "Flutter off", when: "last", text: "Left for last: it flies away" }, // Cave Bat
  "2♣": { name: "Ooze", when: "last", text: "Left for last: +3 damage" }, // Slime
  "3♠": { name: "Rattle", when: "fought", text: "When fought: other bad guys here get +1 damage" }, // Rattling Skull
  "3♣": { name: "Spoil", when: "dealt", text: "Dealt with a potion: it heals 3 less" }, // Sewer Rat
  "4♠": { name: "Haunt", when: "last", text: "Left for last: you lose 2 health" }, // Weepy Ghost
  "4♣": { name: "Snack", when: "fought", text: "When fought: heal 2 afterwards" }, // Mushroom Man
  "5♠": { name: "Envy", when: "watching", text: "When you take a weapon here: +3 damage" }, // Imp
  "5♣": { name: "Scavenge", when: "dealt", text: "Dealt with a weapon: +2 damage" }, // Goblin
  "6♠": { name: "Stare", when: "dealt", text: "When dealt: you can't flee this room" }, // Floating Eye
  "6♣": { name: "Web", when: "last", text: "Left for last: you can't flee the next room" }, // Giant Spider
  "7♠": { name: "Rally", when: "watching", text: "When you fight another bad guy here: +1 damage" }, // Skeleton
  "7♣": { name: "Feed", when: "watching", text: "When you fight another bad guy here: 2 less damage" }, // Man-Eating Plant
  "8♠": { name: "Curse", when: "fought", text: "When fought: potions stop healing in this room" }, // Mummy
  "8♣": { name: "Pack hunter", when: "dealt", text: "Dealt with another bad guy: +2 damage" }, // Dire Wolf
  "9♠": { name: "Tainted brew", when: "dealt", text: "Dealt with a potion: it heals half" }, // Bog Witch
  "9♣": { name: "Fair fight", when: "fought", text: "Fought bare-handed: 2 less damage" }, // Orc Brute
  "10♠": { name: "Drain", when: "last", text: "Left for last: you lose 3 health" }, // Vampire
  "10♣": { name: "Batter", when: "dealt", text: "Dealt with a weapon: it drops to 9 durability" }, // Cyclops
  "J♠": { name: "Parry", when: "fought", text: "Fought with a weapon: it loses 3 more durability" }, // Headless Knight
  "J♣": { name: "Charge", when: "fled", text: "When you flee it: you lose 3 health" }, // Minotaur
  "Q♠": { name: "Wail", when: "dealt", text: "When dealt: other bad guys here get +1 damage" }, // Banshee Queen
  "Q♣": { name: "Stone gaze", when: "fought", text: "Fought with a weapon: it shatters, unless it does slashing damage" }, // Gorgon Queen
  "K♠": { name: "Decay", when: "dealt", text: "When dealt: your weapon loses 3 durability" }, // Lich King
  "K♣": { name: "Regrow", when: "watching", text: "When you drink a potion here: +3 damage" }, // Troll King
  "A♠": { name: "Not yet", when: "fought", text: "Fought above 10 health: leaves you at least 1" }, // Grim Reaper
  "A♣": { name: "Fire breath", when: "dealt", text: "Dealt with a potion: it heals nothing" }, // Ancient Dragon
};

export interface WeaponAbility {
  name: string;
  /** A charge is spent by your next fight with the weapon. The rest happen at once. */
  charge: boolean;
  text: string;
}

/** By weapon power. Each can be used once per weapon. */
export const WEAPON_ABILITIES: Record<number, WeaponAbility> = {
  2: { name: "Backstab", charge: true, text: "Next hit has triple power" }, // Dagger
  3: { name: "Lash", charge: false, text: "Bad guys here do 2 less damage" }, // Whip
  4: { name: "Throw", charge: true, text: "Next hit has triple power, then the spear is gone" }, // Spear
  5: { name: "Cleave", charge: true, text: "Next hit also takes 5 damage off other bad guys here" }, // Axe
  6: { name: "Take aim", charge: true, text: "Next shot ignores durability and doesn't wear the bow" }, // Bow
  7: { name: "Stun", charge: false, text: "Bad guys' abilities stop for the rest of this room" }, // Warhammer
  8: { name: "Blink", charge: false, text: "Flee now, even if you couldn't" }, // Storm staff
  9: { name: "Sharpen", charge: false, text: "Durability goes back to 15" }, // Longsword
  10: { name: "Blessing", charge: false, text: "Heal 6" }, // Greatsword
};
