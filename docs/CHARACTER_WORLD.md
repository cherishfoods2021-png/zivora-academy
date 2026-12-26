# Zivora character world

Agreed with the owner on 23 December 2026, from a proposal he shared ("Zivora
Character World"). Zivora's characters and world are its own designs, not
copies of any other platform's characters, avatars or islands.

## Owner's choices (23 Dec 2026)
- **Style:** 3D cartoon (the owner first picked 2D, then chose 3D after trying a 3D sample on 23 Dec 2026). Devices that can't draw 3D (no WebGL 2) show the same choices as a 2D drawing.
- **World:** one island with learning zones (for example Math Mountain, Story Forest, Science Valley, Code City, Creative Cove, Life Skills Village).
- **Characters:** human avatars for the children, plus four animal companions of Zivora's own (proposed: a curious fox, a wise owl, a patient panda and a creative dragon; names and looks to be agreed before they are built).
- **Where:** the web browser first, which also works on tablets and phones.

## Phases
1. **Avatar creator (built, in 3D):** every child makes their own avatar in their learning space and changes it whenever they like. It shows beside "Hello" in their space, on their tab in My children for their parents, and on My students for their teacher.
2. **Companions (built):** Zippy the Fox (loves exploring), Ollie the Owl (loves knowing things), Piko the Panda (cheers you on) and Lumi the Dragon (loves imagining), plus Billo the Cat (loves puzzles) and Kachu the Turtle (takes it step by step), added at the owner's ask on 26 Dec 2026. Billo and Kachu are Urdu-flavoured names (billi, cat; kachhua, turtle). Stars, gems and trophies for effort and learning milestones come later.
3. **Zivora Island (built, in 3D):** one island with seven learning zones that open learning in that subject (moved ahead of the room at the owner's ask, "Start the island", 24 Dec 2026).
4. **Rewards (built):** each of the nine effort badges on My home unlocks something new for the avatar (owner's ask, "Start the rewards", 24 Dec 2026).
5. The child's own room to decorate, with their achievements and projects.
6. Small learning games and quests in each zone, tied to real learning objectives.
7. Richer exploration of the island, later.

Each phase is a separate piece of work and goes live only with the owner's yes.

## Rules for every phase
- Rewards are for effort, curiosity and persistence. Never for speed, never a race, never a ranking, and never a comparison between children or siblings.
- Children never see assessment results or mastery labels here either (`CLAUDE.md`).
- Areas unlock through learning, not through time spent in the game.
- Inclusive: every child can make a character they feel comfortable with (skin tones, hair types, hijab and topi, glasses, hearing aids).
- An avatar is a set of choices drawn by Zivora (no uploaded photos, no free text), so it can never carry a picture of the child or a message.
- The AI tutor's teaching stays separate from any character's personality.

## Phase 1 in detail
- Choices: skin tone (8), cheeks, hairstyle (9) and hair colour (9), clothes (T-shirt, hoodie, kurta, jumper, jacket, dress) and their colour, on the head (cap, woolly hat, hijab, topi, headband, bow, crown) with a colour for hats and extras, glasses, something extra (headphones, hearing aid, scarf, bow tie, star badge, earrings), how they look (happy, big smile, calm, surprised, cheeky wink, thinking) and a background. "Surprise me" picks at random; "Undo changes" goes back to the saved avatar.
- Drawn in 3D by `frontend/avatar3d-core.js` (the character, made from simple shapes with flat cartoon shading) and `frontend/avatar3d.js` (the turnable stage in My avatar, which blinks and can wave and spin, and still pictures for buttons, tabs and "Hello"). three.js 0.170.0 is served from Zivora's own address (`/vendor/three.module.min.js`, about 690 KB) and only downloaded on pages that show an avatar. The stage draws only while it is on screen and draws less sharp on a slow device.
- Stored in `learner_avatars` (migration 041): one row per learner, written only by the child's own login, read by the child, their guardians, their assigned teacher and admins. In the change log and the family export.
- `frontend/avatar-core.js` holds the choices (and the 2D drawing used when 3D isn't available); `frontend/avatar-view.js` puts the avatar on the pages.

## Phase 2 in detail: companions
- Each child picks one buddy in My avatar ("My buddy" tab) and can change it any time. The buddy stands beside their avatar on the 3D stage, bobs, blinks (Zippy wags his tail, Lumi's sparkle spins), and shows on My home with one friendly line a day.
- The lines are fixed in `frontend/avatar-core.js` (three per companion, picked by the date). They are about curiosity, effort and imagination, never about marks, results or levels, and never compare children. The AI tutor's teaching stays separate from the companions.
- The choice is kept in the avatar's look (`companion`: none, zippy, ollie, piko, lumi, billo or kachu) in `learner_avatars`, so there is no new table. Children who haven't picked one see "Pick a buddy" on My home.
- Built in 3D by `buildCompanion()` in `frontend/avatar3d-core.js` (Zivora's own designs from simple shapes), with a 2D face for devices without WebGL 2.

## Phase 3 in detail: Zivora Island
- "🏝️ Zivora Island" in the child's menu. A small low-poly island with a plaza and fountain in the middle and sandy paths out to six zones, each with its own landmark: Math Mountain (Mathematics), Story Forest (English), Science Valley (Science), Code City (Coding & technology), Creative Cove (Creativity), Life Skills Village (Life skills) and Heritage Hills (Pakistan Studies, added 24 Dec 2026: green hills, a small fort gate of Zivora's own design and a green and white flag). Logical reasoning, Urdu and Islamic studies stay in Learn with Zivora for now.
- The child taps a zone or its name. Their own avatar walks there along the paths with their buddy following, and a card offers "Learn <subject> with Zivora", which opens the tutor in that subject. Dragging turns the island. A new look or buddy saved in My avatar comes along on the next visit.
- Not a game: no scores, timers, rankings or rewards, and nothing is saved, so no database change.
- Zones that grow (owner's asks, "Make zones grow" and "keep zones growing", 24 Dec 2026): each zone grows with the days the child has learned in its subject, meaning days with a finished chat or check-in in that subject, counted on the server with the badges (`subjectDays` in `/api/learner/achievements`). Eight stages: asleep (pale ground, smaller landmark, a seed) until the first day; waking at 1 day (flowers); growing at 3 (more flowers, bushes); blooming at 6 (a ring of light and a turning star); flourishing at 10 (butterflies); sparkling at 15 (drifting sparkles); shining at 21 (lanterns); magical at 30 (a rainbow arch over the path). After that a gem joins a circle over the landmark every 10 more days, up to 8, so there is always a next step. The zone's name shows its emoji (🌰 🌱 🌿 🌸 🦋 ✨ 🌟 🌈), its card says how many days so far and how many more to the next step, and a zone that grew since the child's last visit gets a cheer. Effort only, never marks or speed; it never shrinks, so a break takes nothing away; and it is never compared with anyone. No database change: the days come from the chats and check-ins already recorded.
- Light for Chromebooks and tablets: three.js loads only when the island is first opened; about 25,000 triangles with the avatar and buddy; drawn no sharper than 1.5x; about 15 drawings a second when nothing moves; nothing drawn off screen or in a hidden tab; and no movement at all for children whose device asks for less motion (the child is simply placed at the zone). Devices without WebGL 2 get the seven zones as a list with the same cards.
- Code: `frontend/island-core.js` (zones, island model, routes along the paths, and the live `IslandWorld` class made per three.js copy so Node can run it), `frontend/island.js` (loads three.js), `frontend/island-view.js` (the section, labels, card and list), tests in `frontend/island-core.test.js` and the browser test.

## Phase 4 in detail: rewards
- Each effort badge (`BADGES` in `server/learner-home-core.js`, counted only from chats finished, subjects explored, check-ins finished, journal entries and days of learning) unlocks one new thing for the avatar:

| Badge | Reward |
|---|---|
| First chat with Zivora | Explorer backpack |
| 5 learning chats | Leaf crown |
| 20 learning chats | Star cape |
| Explored 3 subjects | Explorer hat |
| Explored 7 subjects | Rainbow jumper |
| First check-in finished | Lion hood |
| 5 journal entries | Inventor goggles |
| 20 journal entries | Starry space background |
| Learned on 10 different days | Sparkle wings |

- In My avatar the rewards show in their usual tabs with a 🔒 and how to earn them, and all together in a 🎁 Rewards tab ("Wear it"). A note says when something new has been unlocked, and My home has a "See what my badges unlocked" button by the badges.
- Never for marks, results, levels or speed; never ranked or compared; once earned, kept. The choices everyone has from the start (skin tones, hair, hijab, topi, glasses, hearing aid) are never rewards, and "Surprise me" never hands out a locked one.
- No database change: rewards are worked out from the badges, and the choice is kept in the avatar's look like any other. The lock is on the page; the database accepts any of Zivora's choices, so a child who got round the page could wear a reward early. Nothing is compared, so that harms no one; a database check can be added later if wanted.
- Code: `REWARDS`, `locked()` and `unlockedOnly()` in `frontend/avatar-core.js` (and the 2D drawings), the 3D shapes in `frontend/avatar3d-core.js`, the Rewards tab in `frontend/avatar-view.js`. Tests in `frontend/avatar-core.test.js`, `frontend/avatar3d-core.test.js` and the browser test.

## Learning points (26 Dec 2026)
- My home's achievements card shows one running total of ⭐ learning points, "+N this week" and "How I earn points": 10 for each chat finished with Zivora, 15 for each check-in finished, 5 for each journal entry, 5 for each day of learning. Effort only, never marks or speed; it never goes down and is never shown beside another child's. Worked out on the server with the badges, so no database change.

