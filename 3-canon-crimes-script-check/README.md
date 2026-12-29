# 3. Script checker

**From:** Canon Crimes, my podcast that puts movie sequels on trial. AI voices read the scripts. A Claude Code plugin takes an episode from script to video, and this is the helper that runs before anything costs money.

**The problem:** the first episode went out with three wrong facts in it. AI voices also cost money each time, so a mistake is cheaper to catch in the script.

**How it works:** the checker won't pass a script that has no sources, is missing a part, or has a line the voice service can't read. Then it splits the script into requests that fit the service's limit. It never puts two sections in one request, so the chapter times on the video can be worked out from the real length of each audio file.

## Try it

```
cd 3-canon-crimes-script-check
node script-check.mjs check sample-script.json
node script-check.mjs voice-plan sample-script.json sample-voices.json
node --test test/script-check.test.mjs
```

Delete the `sources` line from the sample script and run the check again to see it stopped.

## Good to know

- It checks that sources are listed. It can't tell whether they're right. A person still has to read them.
- This version was written on December 28, 2026. The checker is tested. The whole plugin hasn't made a full episode with it yet.
- This is a trimmed copy. The sample movie is invented and the voice ids are placeholders.
