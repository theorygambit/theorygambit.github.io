import { loadCompendiumParts } from "../content/loader";
import { BookLibrary } from "./BookLibrary";

/** The one library the app uses. Tests build their own with `BookLibrary.build`. */
export const library = BookLibrary.build(loadCompendiumParts());

export { BookLibrary } from "./BookLibrary";
export { Chapter } from "./Chapter";
export { Theory } from "./Theory";
