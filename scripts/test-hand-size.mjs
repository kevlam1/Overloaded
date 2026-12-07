// Checks shared/hand-size.mjs: the hand card size setting, one for each view and one for Solo (entry 444).
import assert from 'node:assert/strict';
import { cleanSize, readSize, writeSize, sizeScale, sizeWords, sizeKey, defaultSize, DEFAULT_SIZE, MIN_SIZE, MAX_SIZE } from '../shared/hand-size.mjs';

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; };

check('nothing or junk gives the default', () => { assert.equal(readSize(null), DEFAULT_SIZE); assert.equal(readSize('big'), DEFAULT_SIZE); assert.equal(cleanSize(NaN), DEFAULT_SIZE); });
check('kept in range, up to 200% (Kevin, 2026-12-06)', () => { assert.equal(cleanSize(10), MIN_SIZE); assert.equal(cleanSize(900), MAX_SIZE); assert.equal(MAX_SIZE, 200); });
check('rounded to the step', () => { assert.equal(cleanSize(124), 120); assert.equal(readSize('136'), 140); });
check('written as it is read', () => { assert.equal(writeSize(133), '130'); assert.equal(readSize(writeSize(133)), 130); });
check('the scale and the words', () => { assert.equal(sizeScale(120), 1.2); assert.equal(sizeWords(80), '80%'); });
check('the defaults: Grid 150% (170% until entry 445), Sidebar 130%, Shared 130%, Solo 100% (Kevin, 2026-12-06)', () => { assert.deepEqual(['grid', 'sidebar', 'shared', 'solo'].map((v) => readSize(null, v)), [150, 130, 130, 100]); assert.equal(defaultSize('nonsense'), 100); });
check('each view is kept apart; Solo keeps the key the one setting had', () => { assert.deepEqual(['solo', 'grid', 'sidebar', 'shared'].map(sizeKey), ['overloaded.handSize', 'overloaded.handSize.grid', 'overloaded.handSize.sidebar', 'overloaded.handSize.shared']); });

console.log(`All hand size checks passed (${checks}).`);
