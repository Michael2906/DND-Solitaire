// The original stronghold: the undead and their friends (spades), beasts and brutes (clubs).
import { MAX_HEALTH, adjust, baseValue, heal, hurt, isFoe, isMinion, isPotion, isWeapon, loseWeapon, others, resists, roomValue, same, weak, wear } from "../cards";
import type { Pack } from "./types";
import { kindOf } from "../game";

export const castle: Pack = {
  id: "castle",
  name: "The Castle",
  blurb: "Skeletons, trolls and a dragon in the BBEG's dungeon.",
  pitch: "The BBEG has you locked in a stronghold with 20 health and nothing else. Fight your way out, one room at a time.",
  // One of each pair is weak and the other resists, so neither suit is the easy one.
  foes: {
    // Cave Bat
    "2♠": { trait: weak("piercing"), ability: { name: "Flutter off", when: "last", text: "Left for last: it flies away", go: (s, me) => [{ ...s, room: [], discard: [...s.discard, me.card] }, "The bat flies away."] } },
    // Slime
    "2♣": { trait: resists("bludgeoning"), ability: { name: "Ooze", when: "last", text: "Left for last: +3 damage", go: (s) => [adjust(s, 3, () => true), "The slime swells: +3 damage."] } },
    // Rattling Skull
    "3♠": { trait: resists("piercing"), ability: { name: "Rattle", when: "fought", text: "When fought: other bad guys here get +1 damage", go: (s) => (s.room.some(isMinion) ? [adjust(s, 1, isFoe), "Other bad guys here get +1 damage."] : null) } },
    // Sewer Rat
    "3♣": { trait: weak("slashing"), ability: { name: "Spoil", when: "dealt", text: "Dealt with a potion: it heals 3 less", go: (s) => (s.room.some(isPotion) ? [adjust(s, -3, isPotion), "Potions here heal 3 less."] : null) } },
    // Weepy Ghost
    "4♠": { trait: resists("slashing"), ability: { name: "Haunt", when: "last", text: "Left for last: you lose 2 health", go: (s) => [hurt(s, 2), "The ghost follows you. You lose 2 health."] } },
    // Mushroom Man
    "4♣": { trait: weak("slashing"), ability: { name: "Snack", when: "fought", text: "When fought: heal 2 afterwards", go: (s) => [heal(s, 2), "Tasty. You heal 2."] } },
    // Imp
    "5♠": { trait: resists("slashing"), ability: { name: "Envy", when: "watching", text: "When you take a weapon here: +3 damage", go: (s, me, act) => (act?.did === "arm" ? [adjust(s, 3, same(me)), "The imp wanted that: +3 damage."] : null) } },
    // Goblin
    "5♣": { trait: weak("bludgeoning"), ability: { name: "Scavenge", when: "dealt", text: "Dealt with a weapon: +2 damage", go: (s, me) => (s.room.some(isWeapon) ? [adjust(s, 2, same(me)), "The goblin arms itself: +2 damage."] : null) } },
    // Floating Eye
    "6♠": { trait: weak("piercing"), ability: { name: "Stare", when: "dealt", text: "When dealt: you can't flee this room", go: (s) => [{ ...s, trapped: true }, "You can't flee this room."] } },
    // Giant Spider
    "6♣": { trait: resists("piercing"), ability: { name: "Web", when: "last", text: "Left for last: you can't flee the next room", go: (s) => [{ ...s, trapped: true }, "You can't flee the next room."] } },
    // Skeleton
    "7♠": { trait: weak("bludgeoning"), ability: { name: "Rally", when: "watching", text: "When you fight another bad guy here: +1 damage", go: (s, me, act) => (act?.did === "fight" ? [adjust(s, 1, same(me)), "The skeleton takes heart: +1 damage."] : null) } },
    // Man-Eating Plant
    "7♣": { trait: resists("bludgeoning"), ability: { name: "Feed", when: "watching", text: "When you fight another bad guy here: 2 less damage", go: (s, me, act) => (act?.did === "fight" ? [adjust(s, -2, same(me)), "The plant eats its fill: 2 less damage."] : null) } },
    // Mummy
    "8♠": { trait: weak("slashing"), ability: { name: "Curse", when: "fought", text: "When fought: potions stop healing in this room", go: (s) => [{ ...s, potionUsed: true }, "Potions won't heal you in this room."] } },
    // Dire Wolf
    "8♣": { trait: resists("bludgeoning"), ability: { name: "Pack hunter", when: "dealt", text: "Dealt with another bad guy: +2 damage", go: (s, me) => (others(s, me).some(isFoe) ? [adjust(s, 2, same(me)), "The wolf has company: +2 damage."] : null) } },
    // Bog Witch
    "9♠": { trait: weak("piercing"), ability: { name: "Tainted brew", when: "dealt", text: "Dealt with a potion: it heals half", go: (s) => (s.room.some(isPotion) ? [{ ...s, room: s.room.map((x) => (isPotion(x) ? { ...x, bonus: Math.floor(roomValue(x) / 2) - baseValue(x) } : x)) }, "Potions here heal half."] : null) } },
    // Orc Brute
    "9♣": { trait: resists("bludgeoning"), ability: { name: "Fair fight", when: "fought", text: "Fought bare-handed: 2 less damage", twist: (_s, _me, used) => (used ? null : { by: -2, what: "The orc respects bare fists: 2 less damage." }) } },
    // Vampire
    "10♠": { trait: weak("piercing"), ability: { name: "Drain", when: "last", text: "Left for last: you lose 3 health", go: (s) => [hurt(s, 3), "The vampire feeds. You lose 3 health."] } },
    // Cyclops
    "10♣": { trait: resists("bludgeoning"), ability: { name: "Batter", when: "dealt", text: "Dealt with a weapon: it drops to 9 durability", go: (s) => (s.room.some(isWeapon) ? [{ ...s, room: s.room.map((x) => (isWeapon(x) ? { ...x, battered: true } : x)) }, "Weapons here drop to 9 durability."] : null) } },
    // Headless Knight
    "J♠": { trait: resists("slashing"), ability: { name: "Parry", when: "fought", text: "Fought with a weapon: it loses 3 more durability", go: (s, _me, act) => (act?.used ? [wear(s, 3), "Your weapon loses 3 more durability."] : null) } },
    // Minotaur
    "J♣": { trait: weak("bludgeoning"), ability: { name: "Charge", when: "fled", text: "When you flee it: you lose 3 health", go: (s) => [hurt(s, 3), "The minotaur catches you as you run. You lose 3 health."] } },
    // Banshee Queen
    "Q♠": { trait: resists("piercing"), ability: { name: "Wail", when: "dealt", text: "When dealt: other bad guys here get +1 damage", go: (s, me) => (others(s, me).some(isMinion) ? [adjust(s, 1, (x) => isFoe(x) && !same(me)(x)), "Other bad guys here get +1 damage."] : null) } },
    // Gorgon Queen
    "Q♣": { trait: weak("slashing"), ability: { name: "Stone gaze", when: "fought", text: "Fought with a weapon: it shatters, unless it does slashing damage", go: (s, _me, act) => (act?.used && kindOf(act.used).type !== "slashing" ? [loseWeapon(s), `Your ${act.used.label} weapon turns to stone and shatters.`] : null) } },
    // Lich King
    "K♠": { trait: weak("bludgeoning"), ability: { name: "Decay", when: "dealt", text: "When dealt: your weapon loses 3 durability", go: (s) => (s.weapon ? [wear(s, 3), "Your weapon loses 3 durability."] : null) } },
    // Troll King
    "K♣": { trait: resists("slashing"), ability: { name: "Regrow", when: "watching", text: "When you drink a potion here: +3 damage", go: (s, me, act) => (act?.did === "drink" ? [adjust(s, 3, same(me)), "The troll heals too: +3 damage."] : null) } },
    // Grim Reaper
    "A♠": { trait: resists("piercing"), ability: { name: "Not yet", when: "fought", text: "Fought above 10 health: leaves you at least 1", save: (s, damage) => (s.health > 10 && damage >= s.health ? [s.health - 1, "The reaper leaves you with 1 health."] : null) } },
    // Ancient Dragon
    "A♣": { trait: weak("piercing"), ability: { name: "Fire breath", when: "dealt", text: "Dealt with a potion: it heals nothing", go: (s) => (s.room.some(isPotion) ? [{ ...s, room: s.room.map((x) => (isPotion(x) ? { ...x, bonus: -baseValue(x) } : x)) }, "Potions here boil dry and heal nothing."] : null) } },
  },
  weapons: {
    // Dagger
    2: { type: "piercing", ability: { name: "Backstab", charge: true, text: "Next hit has triple power", power: (p) => p * 3 } },
    // Whip
    3: { type: "slashing", ability: { name: "Lash", charge: false, text: "Bad guys here do 2 less damage", can: (s) => s.room.some((rc) => isMinion(rc) && roomValue(rc) > 0), idle: "No bad guy here to hit.", use: (s) => [adjust(s, -2, isFoe), "Bad guys here do 2 less damage."] } },
    // Spear
    4: { type: "piercing", ability: { name: "Throw", charge: true, text: "Next hit has triple power, then the spear is gone", power: (p) => p * 3, after: (s) => [loseWeapon(s), "Your spear is gone."] } },
    // Axe
    5: { type: "slashing", ability: { name: "Cleave", charge: true, text: "Next hit also takes 5 damage off other bad guys here", hit: (s) => [adjust(s, -5, isFoe), "Cleave! Other bad guys here do 5 less damage."] } },
    // Bow
    6: { type: "piercing", ability: { name: "Take aim", charge: true, text: "Next shot ignores durability and doesn't wear the bow", hitsAnything: true, wearless: true } },
    // Warhammer
    7: { type: "bludgeoning", ability: { name: "Stun", charge: false, text: "Bad guys' abilities stop for the rest of this room", can: (s) => !s.silenced && s.room.some(isMinion), idle: "No bad guy here has an ability to stop.", use: (s) => [{ ...s, silenced: true, trapped: false }, "Bad guys' abilities stop for this room."] } },
    // Storm staff
    8: { type: "bludgeoning", ability: { name: "Blink", charge: false, text: "Flee now, even if you couldn't", can: (s) => s.deck.length > 0, idle: "There's nowhere left to go.", use: (s) => [s, "You vanish in a flash of lightning."], flees: true } },
    // Longsword
    9: { type: "slashing", ability: { name: "Sharpen", charge: false, text: "Durability goes back to 15", can: (s) => s.weapon!.lastFought !== null, idle: "It's already as sharp as it gets.", use: (s) => [{ ...s, weapon: { ...s.weapon!, lastFought: null } }, "Your weapon is as good as new."] } },
    // Greatsword
    10: { type: "holy", ability: { name: "Blessing", charge: false, text: "Heal 6", can: (s) => s.health < MAX_HEALTH, idle: "You're already at full health.", use: (s) => [heal(s, 6), `You heal ${Math.min(6, MAX_HEALTH - s.health)}.`] } },
  },
};
