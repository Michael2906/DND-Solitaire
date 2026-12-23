// The Sunken Fortress: a drowned pirate crew (spades) and the sea beasts that moved in (clubs).
import { MAX_HEALTH, adjust, durability, heal, hurt, isFoe, isMinion, isPotion, loseWeapon, others, resists, roomValue, same, strongest, weak, wear } from "../cards";
import type { Pack } from "./types";
import { powerAgainst } from "../game";

export const sunken: Pack = {
  id: "sunken",
  name: "The Sunken Fortress",
  blurb: "A drowned pirate crew, and worse things with tentacles.",
  pitch: "The BBEG's pirate fortress sank with you locked in the brig. You have 20 health, one big breath and nothing else. Fight your way up.",
  foes: {
    // Ghost Parrot
    "2♠": { trait: weak("piercing"), ability: { name: "Squawk", when: "watching", text: "When you drink a potion here: other bad guys get +1 damage", go: (s, me, act) => (act?.did === "drink" && others(s, me).some(isMinion) ? [adjust(s, 1, (x) => isFoe(x) && !same(me)(x)), "The parrot raises the alarm: other bad guys here get +1 damage."] : null) } },
    // Hermit Crab
    "2♣": { trait: resists("slashing"), ability: { name: "Hide", when: "watching", text: "When you take a weapon here: 2 less damage", go: (s, me, act) => (act?.did === "arm" && roomValue(me) > 0 ? [adjust(s, -2, same(me)), "The crab ducks into its shell: 2 less damage."] : null) } },
    // Bone Swabbie
    "3♠": { trait: resists("piercing"), ability: { name: "Mop up", when: "fought", text: "When fought: potions here heal 2 more", go: (s) => (s.room.some(isPotion) ? [adjust(s, 2, isPotion), "The bottles sparkle: potions here heal 2 more."] : null) } },
    // Pufferfish
    "3♣": { trait: weak("piercing"), ability: { name: "Puff up", when: "watching", text: "Whatever else you do here: +1 damage", go: (s, me) => [adjust(s, 1, same(me)), "The pufferfish swells: +1 damage."] } },
    // Barrel Ghost
    "4♠": { trait: weak("bludgeoning"), ability: { name: "Stow away", when: "last", text: "Left for last: your weapon loses 3 durability", go: (s) => (s.weapon ? [wear(s, 3), "Something is gnawing on your weapon. It loses 3 durability."] : null) } },
    // Jellyfish
    "4♣": { trait: resists("bludgeoning"), ability: { name: "Sting", when: "fought", text: "Fought bare-handed: 2 more damage", twist: (_s, _me, used) => (used ? null : { by: 2, what: "You touched it! 2 more damage." }) } },
    // Drowned Deckhand
    "5♠": { trait: weak("slashing"), ability: { name: "Cold grip", when: "fled", text: "When you flee it: you lose 2 health", go: (s) => [hurt(s, 2), "A cold hand grabs your ankle. You lose 2 health."] } },
    // Moray Eel
    "5♣": { trait: resists("piercing"), ability: { name: "Ambush", when: "fought", text: "Fought first in a room: 3 more damage", twist: (s) => (s.interactions === 0 ? { by: 3, what: "The eel was waiting for you: 3 more damage." } : null) } },
    // Lantern Wisp
    "6♠": { trait: resists("piercing"), ability: { name: "Guiding light", when: "last", text: "Left for last: you heal 2", go: (s) => (s.health < MAX_HEALTH ? [heal(s, 2), "The light warms you. You heal 2."] : null) } },
    // Snapping Turtle
    "6♣": { trait: weak("bludgeoning"), ability: { name: "Whetstone shell", when: "fought", text: "Fought with a weapon: it doesn't wear down", go: (s, _me, act) => (act?.used && s.weapon ? [{ ...s, weapon: { ...s.weapon, lastFought: act.used.lastFought } }, "The shell keeps your weapon sharp."] : null) } },
    // Skeleton Buccaneer
    "7♠": { trait: weak("bludgeoning"), ability: { name: "Duel", when: "fought", text: "Fought with a weapon: 2 less damage", twist: (_s, _me, used) => (used ? { by: -2, what: "A proper duel, by the code: 2 less damage." } : null) } },
    // Piranha Shoal
    "7♣": { trait: resists("piercing"), ability: { name: "Frenzy", when: "dealt", text: "When dealt: +1 damage for every other bad guy here", go: (s, me) => { const n = others(s, me).filter(isFoe).length; return n ? [adjust(s, n, same(me)), `The piranhas smell a fight: +${n} damage.`] : null; } } },
    // Cursed Gunner
    "8♠": { trait: resists("bludgeoning"), ability: { name: "Broadside", when: "dealt", text: "When dealt: you lose 3 health, but never your last", go: (s) => { const by = Math.min(3, s.health - 1); return by > 0 ? [hurt(s, by), `A cannonball greets you. You lose ${by} health.`] : null; } } },
    // Swordfish
    "8♣": { trait: weak("slashing"), ability: { name: "Run through", when: "fought", text: "Fought third or later in a room: 3 more damage", twist: (s) => (s.interactions >= 2 ? { by: 3, what: "The swordfish had time for a run-up: 3 more damage." } : null) } },
    // Sea Hag
    "9♠": { trait: weak("slashing"), ability: { name: "Bad water", when: "last", text: "Left for last: potions don't heal in the next room", go: (s) => [{ ...s, dry: true }, "The hag spits in the water. Potions won't heal you in the next room."] } },
    // Ink Octopus
    "9♣": { trait: resists("bludgeoning"), ability: { name: "Grapple", when: "watching", text: "When you fight another bad guy here with a weapon: it loses 2 more durability", go: (s, _me, act) => (act?.did === "fight" && act.used && s.weapon ? [wear(s, 2), "The octopus tugs at your weapon. It loses 2 more durability."] : null) } },
    // Siren
    "10♠": { trait: weak("piercing"), ability: { name: "Siren song", when: "fled", text: "When you flee it: you drop your weapon", cost: "lose your weapon", go: (s) => (s.weapon ? [loseWeapon(s), "You swim off in a daze, without your weapon."] : null) } },
    // Hammerhead
    "10♣": { trait: resists("slashing"), ability: { name: "Blood scent", when: "fled", text: "When you flee it: it follows you", cost: "the shark follows", follows: true, go: (s) => [s, "The shark has your scent. It follows you."] } },
    // Quartermaster
    "J♠": { trait: resists("piercing"), ability: { name: "Press gang", when: "dealt", text: "Dealt while you have no weapon: +3 damage", go: (s, me) => (s.weapon ? null : [adjust(s, 3, same(me)), "Unarmed? Easy pickings: +3 damage."]) } },
    // Sea Serpent
    "J♣": { trait: weak("slashing"), ability: { name: "Circle", when: "dealt", text: "Dealt while you have 10 health or less: +2 damage", go: (s, me) => (s.health <= 10 ? [adjust(s, 2, same(me)), "The serpent sees you're weak: +2 damage."] : null) } },
    // Corsair Queen
    "Q♠": { trait: resists("slashing"), ability: { name: "Mutiny", when: "fought", text: "When fought: other bad guys here do 1 less damage", go: (s) => (s.room.some(isMinion) ? [adjust(s, -1, isFoe), "Her crew loses heart: other bad guys here do 1 less damage."] : null) } },
    // Coral Queen
    "Q♣": { trait: weak("bludgeoning"), ability: { name: "Razor coral", when: "fought", text: "When fought: you lose at least 3 health", save: (_s, damage) => (damage < 3 ? [3, "Her coral cuts you anyway. You lose 3 health."] : null) } },
    // Dread Admiral
    "K♠": { trait: resists("bludgeoning"), ability: { name: "Plunder", when: "watching", text: "When you take a weapon here: it drops to 9 durability", go: (s, _me, act) => (act?.did === "arm" && s.weapon && durability(s.weapon) > 9 ? [{ ...s, weapon: { ...s.weapon, lastFought: 10 } }, "The admiral got to it first. It drops to 9 durability."] : null) } },
    // Kraken
    "K♣": { trait: weak("slashing"), ability: { name: "Many arms", when: "fought", text: "When fought: 1 more damage for every other bad guy still here", twist: (s, me) => { const n = others(s, me).filter(isFoe).length; return n ? { by: n, what: `The kraken fights alongside its friends: ${n} more damage.` } : null; } } },
    // Ferryman
    "A♠": { trait: resists("slashing"), ability: { name: "Safe passage", when: "fought", text: "Fought with 10 health or less: 3 less damage", twist: (s) => (s.health <= 10 ? { by: -3, what: "The ferryman takes pity on you: 3 less damage." } : null) } },
    // Leviathan
    "A♣": { trait: weak("piercing"), ability: { name: "Beached", when: "last", text: "Left for last: 3 less damage", go: (s, me) => [adjust(s, -3, same(me)), "The leviathan runs aground: 3 less damage."] } },
  },
  weapons: {
    // Dirk
    2: { type: "piercing", ability: { name: "Low blow", charge: true, text: "Next hit has 6 more power", power: (p) => p + 6 } },
    // Belaying pin
    3: { type: "bludgeoning", ability: { name: "Rum break", charge: false, text: "Potions can heal you again in this room", can: (s) => s.potionUsed, idle: "Potions can still heal you in this room.", use: (s) => [{ ...s, potionUsed: false }, "Potions can heal you again in this room."] } },
    // Boat hook
    4: { type: "slashing", ability: { name: "Fend off", charge: false, text: "The strongest bad guy here does 3 less damage", can: (s) => s.room.some((rc) => isMinion(rc) && roomValue(rc) > 0), idle: "No bad guy here to hold off.", use: (s) => [adjust(s, -3, same(strongest(s)!)), "The strongest bad guy here does 3 less damage."] } },
    // Harpoon
    5: { type: "piercing", ability: { name: "Reel in", charge: true, text: "After your next hit, durability goes back to 15", after: (s) => [{ ...s, weapon: { ...s.weapon!, lastFought: null } }, "You reel your harpoon back in, good as new."] } },
    // Cutlass
    6: { type: "slashing", ability: { name: "Riposte", charge: true, text: "Take half damage from your next hit, rounded down", halves: true } },
    // Anchor
    7: { type: "bludgeoning", ability: { name: "Keelhaul", charge: true, text: "Next hit ignores durability, resistance and the bad guy's ability", hitsAnything: true, unresisted: true, hushes: true } },
    // Blunderbuss
    8: { type: "piercing", ability: { name: "Point blank", charge: true, text: "Next hit has double power, then durability drops to 5", power: (p) => p * 2, after: (s) => (durability(s.weapon!) > 5 ? [{ ...s, weapon: { ...s.weapon!, lastFought: 6 } }, "The barrel splits. Durability drops to 5."] : null) } },
    // Cannon
    9: { type: "bludgeoning", ability: { name: "Round shot", charge: true, text: "Next hit's spare power also comes off the strongest other bad guy here", hit: (s, foe, used) => { const spare = powerAgainst(used, foe) - roomValue(foe); const next = strongest(s); return spare > 0 && next ? [adjust(s, -spare, same(next)), `The ball keeps going! The strongest bad guy here does ${spare} less damage.`] : null; } } },
    // Trident
    10: { type: "holy", ability: { name: "Calm the seas", charge: false, text: "Heal 2 for every bad guy here", can: (s) => s.health < MAX_HEALTH && s.room.some(isFoe), idle: "You need to be hurt, with a bad guy here.", use: (s) => { const by = Math.min(MAX_HEALTH - s.health, 2 * s.room.filter(isFoe).length); return [heal(s, by), `You heal ${by}.`]; } } },
  },
};
