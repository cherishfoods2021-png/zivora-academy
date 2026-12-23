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
2. **Companions (built):** Zippy the Fox (loves exploring), Ollie the Owl (loves knowing things), Piko the Panda (cheers you on) and Lumi the Dragon (loves imagining). Stars, gems and trophies for effort and learning milestones come later.
3. The child's own room to decorate, with their achievements and projects.
4. An interactive 2D Zivora Island.
5. Small learning games and quests in each zone, tied to real learning objectives.
6. Richer 3D exploration of the island, later.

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
- The choice is kept in the avatar's look (`companion`: none, zippy, ollie, piko or lumi) in `learner_avatars`, so there is no new table. Children who haven't picked one see "Pick a buddy" on My home.
- Built in 3D by `buildCompanion()` in `frontend/avatar3d-core.js` (Zivora's own designs from simple shapes), with a 2D face for devices without WebGL 2.
