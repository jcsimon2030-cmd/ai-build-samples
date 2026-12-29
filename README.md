# AI build samples

One small, working piece from each of four things I'm building. AI agents wrote the code. I decide what gets built, what counts as done, and what gets thrown out.

The full projects are private. These pieces were cut out of them and cleaned up so you can read and run them on their own.

| Piece | From | What it does |
| --- | --- | --- |
| [1. Answer checker](1-worn-answer-checker) | Worn, a closet app | Stops an AI stylist from saying something the closet doesn't back up |
| [2. Offline queue](2-protocomp-offline-queue) | ProtoComp, a training app | Keeps saves made with no signal and sends each one when it's back |
| [3. Script checker](3-canon-crimes-script-check) | Canon Crimes, a podcast | Stops a script with missing sources before money is spent on voices |
| [4. Sprite check](4-vesper-sprite-check) | Vesper Deep, a game | Finds holes a background remover left in a painted character |

## If you have two minutes

You need [Node](https://nodejs.org) 22.18 or newer. There is nothing to install for pieces 1 to 3.

```
npm run demo
npm test
```

The demo shows the bug I'd most like you to see. The AI stylist's code had passed all 1,252 of its tests. A second agent reviewed it anyway and got it to tell a closet with 1,200 tops that it was "light on tops". The demo runs that answer through the checker as it was, then as it is now.

Piece 4 is Python and needs two packages:

```
python3 -m venv .venv
. .venv/bin/activate
pip install -r 4-vesper-sprite-check/requirements.txt
npm run test:sprites
```

## How I work

- One agent builds and a different one reviews. The reviewer tries to break it and can say no.
- When a review finds a bug, the bug becomes a test that fails first. Then it gets fixed.
- The AI picks. Plain code counts, checks and writes the final words.
- Nothing goes live without my yes.

Counted from GitHub on December 29, 2026, across Worn and ProtoComp: 56 pull requests opened, and 36 of them reviewed by the agent that didn't open them.

## What this isn't

These are samples, not the products. Each folder says what was changed or left out. All the data in here is made up.

No open source license has been picked yet, so please ask before you reuse any of it.
