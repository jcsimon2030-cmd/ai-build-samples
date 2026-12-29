# 2. Offline queue

**From:** ProtoComp, a training app in private testing.

**The problem:** gyms have bad signal. If you log a set and the save fails, you shouldn't lose it, and it shouldn't be saved twice when the signal comes back.

**How it works:** every save goes into a queue on the phone first. When there's a connection, the queue sends each one and only removes it once the server has it. If the server is down, it waits a bit longer each time, up to a minute. If the server says a save will never work, it's set aside and reported instead of being tried forever.

**The part that's easy to get wrong:** you fix a typo while the old version is still being sent. The server says "got it" about the old one. A simple queue would then delete your fix. This one checks that what was sent is still what's waiting. The second test covers it.

## Try it

```
node --test 2-protocomp-offline-queue/test/outbox.test.ts
```

## Good to know

- `src/outbox.ts` is the file from the app, unchanged. It uses no other packages.
- Eight of the ten tests came from the app and were moved to Node's own test runner. The first and last were written for this copy.
- If the app closes after the server saves but before it answers, the same save is sent again. The server has to spot repeats by their id. That part isn't in this folder.
