# 4. Sprite check

**From:** Vesper Deep, a painted 2D game in progress.

**The problem:** each character is painted on plain paper, then a tool removes the paper. Sometimes it removes some of the character too, and you can see the level through his chest. Across hundreds of frames, that's easy to miss by eye.

**How it works:** it compares each cut-out frame with its original. It fills in from outside the character. Whatever the fill can't reach is inside him. Any pixel in there that was paint in the original and is now see-through is a hole. Paper showing through a bent arm is fine, so it isn't counted.

## Try it

It needs `numpy` and `opencv-python-headless` (setup is in the main README).

```
python3 -m unittest discover -s 4-vesper-sprite-check/test
python3 4-vesper-sprite-check/check_cutout.py originals cutouts
```

The second line is for your own two folders of frames. Matching frames need the same file name.

## Good to know

- It only finds holes that are closed in. A bite out of the edge gets past it, and one of the tests shows that.
- This is a cleaned up copy of a short script. The check is the same. The folders, errors and tests are new.
- The tests draw their own shapes. None of the game's art is here.
