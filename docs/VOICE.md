# Voice chat (English and Urdu)

**Status:** built and tested with stand-in speech services (see `docs/CURRENT_STATUS.md`). Agreed with the owner on 21 Dec 2026; recorded in `docs/DECISIONS.md`.

## Why
Voice is a **main feature** of Zivora Academy, not an add-on. Children talk with their AI tutor so they:
- practise speaking, in English and in Urdu;
- can show what they know even when writing is still hard for them;
- can hear any question or explanation read aloud, which helps younger and less confident readers.

It follows the AI Agent Blueprint (section on voice: "the same teaching and assessment safeguards as text interaction").

## What the child sees (learner space, `/learner.html`)
- A bar at the top: **Talk with Zivora in English / اردو**, and **Zivora reads to me** (on by default). The choices are kept on the device.
- **Tutor:** a red **🎤 Talk** button. Tap, talk, tap **I'm done**. What the child said is turned into text and sent straight away, like talking. The child can still type.
- **Check-ins:** a red **🎤 Say my answer** button. The words go into the answer box first, so the child can check what Zivora heard and fix it before pressing **Send**, because check-in answers are marked.
- Every Zivora message has a **🔊 Listen** button that reads that question or explanation aloud, in English or Urdu. With "Zivora reads to me" on, each new message is read aloud by itself.
- The child's spoken messages show a small 🎤.
- One recording is at most a minute. If the browser has no microphone or the child says no to it, typing still works and Listen still works.

## What the AI is told
- A spoken message reaches the AI marked `[spoken]` (and `[Urdu]` when the child chose Urdu). In check-ins the question carries `answered_aloud` and `child_chose_urdu`.
- Rules (`server/voice-core.js`, `VOICE_RULES` for the tutor and `CHECKIN_VOICE_RULES` for check-ins):
  - spoken answers count for understanding and spoken language like typed ones;
  - spelling, punctuation or a misheard word in a spoken message are the speech recognition's, never the child's; if a task tests spelling or writing, the AI asks the child to type that answer;
  - unclear speech: ask the child to say it again, never guess;
  - if the child chose or speaks Urdu, reply in simple Pakistani Urdu in Urdu script (numbers as digits); in English lessons and English reading checks the English being learned stays in English;
  - replies are written to sound natural read aloud;
  - in the tutor, the AI may gently model better spoken English, without correcting every slip.
- The assessment guidelines still apply in full: support levels, explain-then-recheck and teacher approval are unchanged.

## Records
- Only the **words** are saved, in the same session as typed messages, marked `via: "voice"` (and `lang: "ur"`). Check-in questions answered aloud carry `spoken: true`; tutor evidence from a spoken answer carries `spoken: true`.
- Parents and teachers see "(spoken)" next to spoken answers in the check-in review and tutor conversations.
- **Recordings are never stored** by Zivora: the server passes the audio to the speech service once and keeps only the text. No migration was needed.

## How it works
- `POST /api/voice/transcribe?lang=en|ur` (body: the recording, `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, `audio/wav`; at most about 1.5 MB) returns `{ text }`.
- `POST /api/voice/speak` (`{ text, lang }`, at most 1,200 characters) returns WAV audio (MP3 if the older speech model was used as a fallback).
- Learner logins only (parents and teachers get 403), 20 requests a minute per learner for each. `server/voice.js`.
- Speech goes through `server/ai-provider.js`, so the service can be swapped: OpenAI `gpt-transcribe` (speech to text) and `gpt-realtime-2.1-mini` (text to speech, voice `coral`), since 26 Dec 2026. OpenAI switches off the older `gpt-4o-mini-tts` on 6 Jan 2027 and `gpt-4o-mini-transcribe` on 26 Feb 2027; until then they are used only if the new model fails (never when credits have run out). `gpt-realtime-2.1-mini` only works over OpenAI's Realtime API, so the server opens one short WebSocket per reply and asks the model to read the text word for word (`server/realtime-speech.js`); a rough word check logs a warning if it seems to have answered instead. Railway variables `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_TTS_MODEL` and `OPENAI_TTS_VOICE` change them; a variable that still names a retiring model is ignored (`server/voice-models.js`). It uses the existing `OPENAI_API_KEY`; nothing new to set up.
- The page plays replies from `blob:` addresses (CSP `media-src 'self' blob:`).

## Cost (owner chose this on 21 Dec 2026)
Daily caps per learner (owner, 23 Dec 2026; read-aloud lowered by the owner's "Shorter cap", 26 Dec 2026): about 20 minutes of listening (20 MB of recordings) and about 9 minutes of reading aloud (9,000 letters) a day, so at most about Rs 80 to 90 a learner a day. Past a cap the child is asked to type, or to read the messages, until the next day.

OpenAI, through Zivora's server: about Rs 1.3 a minute for listening to the child and about Rs 7 a minute for Zivora speaking (the Realtime voice costs about 1.7 times the old speech model, per OpenAI's model pages). Listen and read-aloud cost only when audio is played; switching off "Zivora reads to me" stops the automatic reading.

## Spoken English
The Spoken English lesson (`docs/SPOKEN_ENGLISH.md`) uses the same microphone, listening and read-aloud, plus a "Say it like me" button that records a short WAV for Microsoft Azure's pronunciation check (`POST /api/tutor-sessions/:id/say-it`). Those recordings are not stored either.

## Not yet done
- Not yet tried with the real speech models, so the quality of Urdu listening and speaking is untested. Try it with the children and adjust (for example the voice) before relying on it.
- Reading aloud *by the child* as an assessed skill (fluency, Quran recitation) is not assessed from audio; the AI sees only text.
- No continuous hands-free conversation: the child taps to talk each time.
