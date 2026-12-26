# Spoken English (speaking coach with pronunciation checks)

**Status:** built and tested with stand-in AI and pronunciation services (see `docs/CURRENT_STATUS.md`). Chosen by the owner on 26 Dec 2026 ("Yes, build it": the role-play coach with pronunciation checks), recorded in `docs/DECISIONS.md`.

## Why
The owner wants Zivora to teach languages, starting with spoken English, and pronunciation is a must. Voice chat already exists (`docs/VOICE.md`), so Spoken English is a lesson in Learn with Zivora that uses it, plus Microsoft Azure's pronunciation check, which scores how each word and sound was said.

## What the child sees
- **🗣️ Spoken English** in Learn with Zivora (and on My home's subject list), for every learner.
- Each day a **role-play scene** for the child's English stage: Zivora plays a part (a shopkeeper, a waiter, a friend on the phone, a club leader, the other team in a debate) and the child does the task. Thirty scenes, six per stage (`server/spoken-english-core.js`, `SCENES`). The same child gets the same scene all day and another one the next day.
- Zivora replies in character, gently models a better way to say one thing ("You could also say: ..."), and about every second reply gives a short **"Say it like me"** sentence, shown in a yellow card with **🔊 Hear it** and **🎤 Say it**. Only the newest card stays.
- The child taps 🎤 Say it, says the sentence, taps "I'm done". Zivora shows what it heard and gives **one friendly tip** on the hardest word or sound (for example where the tongue goes for "th"), then carries on. **The child never sees a score**, in keeping with "children never see marks or results".
- Extra buttons in this lesson: **Say it slowly**, **Help in Urdu** (a short explanation in Urdu, then back to English) and **New scene**.
- The usual 🎤 Talk, typing, Listen and "Zivora reads to me" all work as in other lessons. A finished lesson counts as a finished chat for learning points, badges and the island.

## Stages
The scene list follows the child's **approved English stage** (`learner_stages`, migration 046). With no approved stage yet, the stage comes from the child's age (`STAGE_FROM_AGE`). The tutor is given the Mastery Framework's English **Speaking and listening**, **Vocabulary** and **Grammar and punctuation** objectives around that stage.

## Records
- Sessions are tutor sessions with the subject "Spoken English" (`tutor_sessions`, no new table). Their evidence counts toward **English** (`recordSubject` in `server/tutor-core.js`, `recordSubjectOf` in `server/mastery-framework.js`), mostly the Speaking and listening strand, which a typed check-in can't assess. Support levels and the assessment guidelines apply as everywhere.
- A pronunciation check is saved on the child's message in the conversation as `pron`: the sentence, what was heard, the overall, accuracy, fluency and completeness scores (out of 100), each word's score and error type (omitted, mispronounced), the hardest sound in a weak word, and up to three words to practise. It is **not** evidence for a framework objective.
- Parents and the teacher see, in the session's conversation, "Say it like me: ..." under Zivora's message and "Pronunciation check of ...: overall 71, accuracy 68, fluency 80, completeness 100 (out of 100); to practise: three" under the child's. The session summary names the words or sounds to practise.
- **Recordings are never stored.** The server passes the WAV to Azure once and keeps only the scores and the words heard. No migration was needed.

## How it works
- The page records the sentence as 16 kHz mono 16-bit WAV in the browser (`frontend/wav-core.js`, `ZivoraVoice.attachSayIt` in `frontend/voice.js`), at most 15 seconds.
- `POST /api/tutor-sessions/:id/say-it?msg=N` (body: the WAV). `N` is the number of Zivora's message in the conversation; the server takes the sentence from the saved conversation, never from the browser. Learner only, own open Spoken English session only; WAV checked (`checkWav`), at most 20 seconds.
- The server sends it to Azure AI Speech's speech to text REST API for short audio with a `Pronunciation-Assessment` header (reference text, HundredMark, Phoneme granularity, Comprehensive, miscue on), `language=en-US`, `format=detailed` (`server/pronunciation.js`). The result becomes `pron` (`pronunciationResult`), and the tutor gets a note naming the words to practise, the hardest sounds and words left out, **with no numbers**, so it can't pass scores on (`pronunciationNote`).
- The AI's answers for this lesson use the `zivora_spoken_open` and `zivora_spoken_turn` schemas: the usual fields plus `say_it`, which the server keeps only if it is 2 to 16 plain words (`cleanSayIt`).
- Without Azure set up, `GET /api/tutor-sessions/mine` says `pronunciation: false` and the Say it button still works: the page turns the recording into text with the usual listening (`/api/voice/transcribe`) and sends it as a spoken message, with no scores.

## Setting up Azure (owner)
1. Create a Microsoft Azure account (it asks for a card at sign-up).
2. In the Azure portal, create a **Speech** resource (Azure AI services > Speech service). Choose a region (for example Central India or East US) and the **Free F0** tier to start; upgrade to Standard S0 if the free hours run out.
3. Open the resource's **Keys and Endpoint** page and copy **Key 1** and the **Location/Region**.
4. In Railway, on the Zivora service, add the variables `AZURE_SPEECH_KEY` (the key) and `AZURE_SPEECH_REGION` (the region, written like `centralindia` or `eastus`). `AZURE_SPEECH_ENDPOINT` (the resource's own `https://...cognitiveservices.azure.com` address) can be used instead of the region. Railway redeploys by itself.
Never paste the key into a chat or the repository.

## Cost
- OpenAI, for the lesson's AI, listening and read-aloud: the same as any spoken tutor lesson, within the daily voice caps in `docs/VOICE.md` (about Rs 1,200 a child a month for 10 minutes a day).
- Azure: pronunciation assessment is billed as speech to text by audio time. The free F0 tier covers 5 audio hours a month for the account (Azure pricing page, 26 Dec 2026), which covers about 2 to 3 minutes of checked speech a child a day for three children. Past that, a few hundred rupees a child a month at Azure's standard rate (about $1 an hour per a Microsoft Q&A answer; check Azure's calculator).
- Cap: 40 checks per learner per day (`PRONUNCIATION_LIMITS.checksPerDay`, kept in the server's memory like the voice caps), at most 20 seconds each.

## Not yet done
- Not tried with the real Azure service or children's voices. Azure's scores are made for clear speech and may be less reliable for young children; try it with the children and adjust (for example how strict "words to practise" is, 60 out of 100 today) before relying on it.
- Pronunciation scores are not used for stages or mastery.
- Only English (en-US) is checked; Urdu pronunciation is not.
- No hands-free conversation: the child taps to talk each time.
