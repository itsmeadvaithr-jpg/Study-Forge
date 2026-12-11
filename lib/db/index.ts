import { DexieRepository } from "./dexie-repository";
import type { IStorageRepository } from "./repository";

export * from "./types";
export type { IStorageRepository } from "./repository";
export { StudyForgeDB, db } from "./database";
export { DexieRepository } from "./dexie-repository";

export const storageRepository: IStorageRepository = new DexieRepository();
