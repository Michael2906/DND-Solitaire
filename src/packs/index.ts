// Every stronghold there is. To add one: a rules file here, its drawings, its attacks, and its id in PackId.
import type { PackId } from "../cards";
import { castle } from "./castle";
import { sunken } from "./sunken";
import type { Pack } from "./types";

export const PACKS: Record<PackId, Pack> = { castle, sunken };

export const isPack = (id: string | null): id is PackId => id !== null && Object.hasOwn(PACKS, id);
