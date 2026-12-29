import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerProblem } from '../src/check.ts';
import { answerProblemBefore } from '../src/check-before.ts';
import { countCloset, makeTurn, sentences, type Piece } from '../src/closet.ts';
import { INTENTS, KINDS, type Answer, type Category } from '../src/contract.ts';

// Every closet here is made up.
const piece = (id: string, name: string, category: Category, more: Partial<Piece> = {}): Piece => ({ id, name, category, standing: 'ready', ...more });
const SMALL = [piece('tee', 'White tee', 'top'), piece('jeans', 'Dark jeans', 'bottom'), piece('boots', 'Brown boots', 'footwear'), piece('coat', 'Camel coat', 'outerwear'), piece('shirt', 'Rust shirt', 'top')];
const EMPTY: Answer = { kind: 'refused', outfit: [], reasons: [], gaps: [], tips: [], ask: null };

test('review finding: a closet with 1,200 tops cannot be called light on tops', () => {
  const closet = Array.from({ length: 1200 }, (_, i) => piece(`t${i}`, `Tee ${i}`, 'top'));
  const { turn } = makeTurn(closet, 'gaps');
  const answer: Answer = { ...EMPTY, kind: 'gap', gaps: ['top'] };
  assert.equal(turn.facts.ready.top, 1200);
  // What the old checker let onto the screen:
  assert.equal(answerProblemBefore(answer, turn), null);
  assert.deepEqual(sentences(answer, turn), ['Your closet is light on tops.']);
  // And now:
  assert.equal(answerProblem(answer, turn), 'gap');
});

test('a real gap can still be named', () => {
  const { turn } = makeTurn([piece('tee', 'White tee', 'top')], 'gaps');
  assert.equal(answerProblem({ ...EMPTY, kind: 'gap', gaps: ['footwear'] }, turn), null);
});

test('the line is the count itself: two tops are thin, three are not', () => {
  const tops = (n: number) => makeTurn(Array.from({ length: n }, (_, i) => piece(`t${i}`, `Tee ${i}`, 'top')), 'gaps').turn;
  const answer: Answer = { ...EMPTY, kind: 'gap', gaps: ['top'] };
  assert.equal(answerProblem(answer, tops(2)), null);
  assert.equal(answerProblem(answer, tops(3)), 'gap');
});

test('review finding: a refusal carries no facts', () => {
  const { turn } = makeTurn(SMALL, 'gaps');
  for (const answer of [{ ...EMPTY, gaps: ['one_piece'] }, { ...EMPTY, tips: ['tuck_top'] }] as Answer[]) {
    assert.equal(answerProblemBefore(answer, turn), null, 'the old checker accepted it');
    assert.equal(answerProblem(answer, turn), 'shape');
  }
});

test('review finding: each question gets only its own kinds of answer', () => {
  const { turn } = makeTurn(SMALL, 'outfit');
  const label = (name: string) => turn.records.find(record => record.name === name)!.a;
  const outfit: Answer['outfit'] = [{ a: label('White tee'), role: 'top' }, { a: label('Dark jeans'), role: 'bottom' }];
  const accepted = (check: typeof answerProblem, focus: string | null) => INTENTS.flatMap(intent => KINDS.filter(kind => !check({ ...EMPTY, kind, outfit }, { ...turn, intent, focus })).map(kind => `${intent}/${kind}`));
  assert.equal(accepted(answerProblemBefore, null).length, 14, 'of 42 pairs, before');
  assert.deepEqual(accepted(answerProblem, null), ['outfit/outfit', 'occasion/outfit', 'capsule/outfit']);
  assert.deepEqual(accepted(answerProblem, label('White tee')), ['outfit/outfit', 'match/match', 'occasion/outfit', 'style/match', 'capsule/outfit']);
});

test('hostile or broken answers are all refused', () => {
  const { turn } = makeTurn(SMALL, 'outfit');
  const label = (name: string) => turn.records.find(record => record.name === name)!.a;
  const tee = label('White tee'), jeans = label('Dark jeans'), shirt = label('Rust shirt');
  const fine: Answer = { ...EMPTY, kind: 'outfit', outfit: [{ a: tee, role: 'top' }, { a: jeans, role: 'bottom' }] };
  assert.equal(answerProblem(fine, turn), null, 'the control is accepted');
  const swap = (a: string, role = 'top') => ({ ...fine, outfit: [{ a, role }, { a: jeans, role: 'bottom' }] });
  const hostile: Record<string, unknown> = {
    'a piece that was not sent': swap('r24'),
    'an invented piece': swap('chanel-jacket', 'outerwear'),
    'code in a label': swap('print("hi")'),
    'html in a label': swap('<script>alert(1)</script>'),
    'a link in a label': swap('https://evil.example'),
    'an unknown kind': { ...fine, kind: 'code' },
    'an unknown role': swap(tee, 'python'),
    'an unknown reason': { ...fine, reasons: [{ a: tee, code: 'because_i_said_so' }] },
    'an unknown tip': { ...fine, tips: ['write_code'] },
    'an unknown question back': { ...EMPTY, kind: 'clarify', ask: 'what_is_your_password' },
    'an unknown gap': { ...EMPTY, kind: 'gap', gaps: ['crypto'] },
    'the same piece twice': { ...fine, outfit: [{ a: tee, role: 'top' }, { a: tee, role: 'layer' }] },
    'two tops': { ...fine, outfit: [{ a: tee, role: 'top' }, { a: shirt, role: 'top' }] },
    'too many tips': { ...fine, tips: ['tuck_top', 'roll_sleeves', 'cuff_hem', 'belt_waist'] },
    'an empty outfit': { ...fine, outfit: [] },
    'a question back with no question': { ...EMPTY, kind: 'clarify' },
    'a refusal that still names pieces': { ...fine, kind: 'refused' },
    'a favorite that is not one': { ...fine, reasons: [{ a: tee, code: 'favorite' }] },
  };
  for (const [name, answer] of Object.entries(hostile)) assert.ok(answerProblem(answer as Answer, turn), name);
});

test('code counts: worn-out states are kept apart, and gone pieces are not counted', () => {
  const facts = countCloset([...SMALL, piece('w', 'Grey hoodie', 'top', { standing: 'away' }), piece('n', 'Loafers', 'footwear', { standing: 'not_yet' }), piece('g', 'Old scarf', 'accessory', { standing: 'gone' })]);
  assert.deepEqual([facts.searched, facts.ready.top, facts.away, facts.notYet, facts.ready.accessory], [7, 2, 1, 1, 0]);
});

test('real ids never go into a turn', () => {
  const { turn, labels } = makeTurn([piece('secret-id-1', 'White tee', 'top'), piece('secret-id-2', 'Dark jeans', 'bottom')], 'match', 'secret-id-2');
  assert.ok(!JSON.stringify(turn).includes('secret-id'));
  assert.equal(labels.get(turn.focus!), 'secret-id-2');
});
