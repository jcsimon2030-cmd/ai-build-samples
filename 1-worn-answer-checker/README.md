# 1. Answer checker

**From:** Worn, an app that keeps track of the clothes you own. It has an AI stylist called Winnie. She is built but switched off, and has never answered a customer.

**The problem:** an AI can say something false in a confident voice. Winnie should never name a piece you don't own, or tell you that you need something you have plenty of.

**How it works:** the AI never writes a sentence. It picks from fixed lists: which pieces, which reason, which gap. Code checks every pick against your real closet, and only then does the app write the words. If one part fails, the whole answer is thrown out.

**What went wrong:** the first version passed all 1,252 of its tests. Then a second agent reviewed it and made up an answer that said "tops" was a gap in a closet with 1,200 of them. The checker let it through, because it only asked "is tops a real category?" and never compared it with the count. That review found eight problems in all. Two of them are covered here by the three tests named "review finding", and each one shows the old checker accepting the answer and the new one refusing it.

## Try it

From the top folder:

```
npm run demo
node --test 1-worn-answer-checker/test/check.test.ts
```

## Where to look

- `src/check.ts` is the checker. The fix is the line under "The fix".
- `src/check-before.ts` is the old version, kept so you can see it fail.
- `src/contract.ts` holds the fixed lists.
- `src/closet.ts` counts the closet and writes the sentences.

## Good to know

- The 1,200 tops answer was built by the reviewer to test the checker. It didn't come from a live AI reply.
- This is a cut down copy. Left out: the call to the AI, search, permissions, spending limits, and the filter that keeps questions about clothes.
