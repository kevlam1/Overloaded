// Every puzzle (docs/puzzles-plan.md), ready for the lesson engine: its cards (the lessons' card table) and its opponents' answers and blocks
// (reactions.mjs). The puzzles themselves are in the files listed in FILES, easiest first.
import { CARDS } from '../tutorial/lessons/index.mjs';
import { withReactions } from './reactions.mjs';
import * as duels from './duels.mjs';
import * as pods from './pods.mjs';
import * as survive from './survive.mjs';
import * as master from './master.mjs';

const FILES = [duels, pods, survive, master];

export const PUZZLES = FILES.flatMap((file) => file.PUZZLES).map((puzzle) => withReactions({ ...puzzle, kind: 'drill', cards: CARDS })).sort((a, b) => a.stars - b.stars);
export const puzzleById = (id) => PUZZLES.find((puzzle) => puzzle.id === id) ?? null;
