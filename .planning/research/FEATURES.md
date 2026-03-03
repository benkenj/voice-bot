# Feature Research

**Domain:** Voice-first AI Japanese language tutor (personal use, N5-N4 beginner)
**Researched:** 2026-03-02
**Confidence:** MEDIUM — competitor features verified across multiple sources; Japanese-specific and memory findings are MEDIUM confidence (limited primary sources, extrapolated from related domains)

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels broken or incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Voice input with auto-stop | Any voice app needs this; push-to-talk feels clunky for conversation | MEDIUM | VAD preferred over PTT for conversational feel; false-trigger tradeoff exists in noisy environments |
| Low-latency response (<1s to first audio) | Users abandon voice apps that feel slow; conversational rhythm depends on it | HIGH | Streaming at every stage (STT → LLM → TTS); 700ms is the hard limit per PROJECT.md; Praktika confirmed this empirically |
| Natural-sounding TTS voice | Robotic voices break immersion immediately; users notice and disengage | LOW | ElevenLabs multilingual v2 already chosen; this is solved by stack choice |
| Speech recognition that handles learner speech | Learners hesitate, restart, mispronounce — standard ASR trained on fluent speech fails them | MEDIUM | Deepgram Nova 3 handles this; key is tuning for non-native speech patterns not fluent Japanese |
| Tutor responds in appropriate language | A Japanese tutor that responds entirely in Japanese to an N5 learner is useless | MEDIUM | English-dominant with Japanese woven in; not the reverse; requires careful prompting |
| Conversation feels unscripted | Users immediately recognize scripted dialogue and disengage; the "lesson app" feel is a deal-breaker here | HIGH | Soft pedagogical steering, not lesson scripts; this is prompting + architecture work |
| Error correction that isn't annoying | Too much correction kills confidence; too little wastes learning opportunity | MEDIUM | Research strongly supports: max 2-3 errors per turn, use recasts not metalinguistic feedback, don't break flow |
| Post-conversation feedback | Users want to know what they got wrong after the fact, even if not corrected mid-conversation | MEDIUM | Session summary with mistakes, new vocabulary, things to review — async, not real-time |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not expected by default, but are core to the value proposition here.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Persistent memory across sessions | No competitor offers this at the personal-tutor depth level; Duolingo's "Lily" does shallow cross-call notes; Praktika saw 24% Day-1 retention uplift from memory alone | HIGH | Vector store for episodic memory + relational store for learner model; retrieval at session start; this is THE differentiation from all existing apps |
| Tutor knows you personally | Remembers your job, hobbies, name, previous conversations — uses them naturally in conversation | HIGH | Enabled by memory system; requires deliberate extraction and injection; not just vocabulary tracking |
| Code-switching calibrated to level | Other apps force you to pick one language; real tutors mix languages naturally at the right ratio for the learner's level | MEDIUM | English-dominant for N5 beginner; tutor introduces Japanese phrases, switches to English for explanations; system prompt calibration |
| Tutor initiates, not just responds | Most AI tutors wait for input and respond; a real tutor asks unexpected follow-ups, changes topic, challenges you | MEDIUM | Mixed initiative prompting; tutor should sometimes steer conversation rather than always following learner's lead |
| Consistent tutor identity across sessions | Same person every time — voice, personality, teaching style, memory of past conversations | MEDIUM | Persona consistency in system prompt; critical for the "real person" feel; no app currently does this well |
| Tutor that challenges without being sycophantic | Every AI tutor currently praises everything; a good tutor pushes back, sets expectations, occasionally disagrees | MEDIUM | Prompting work; pedagogical stance in system prompt; "honest but encouraging" not "brilliant!" after every sentence |
| Vocabulary exposure tracking | Knows what words you've heard vs. actively used vs. haven't seen yet; reintroduces naturally | HIGH | Requires learner model + word-level logging; allows tutor to organically reuse vocabulary at right intervals |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems for this specific product.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Gamification (streaks, XP, badges) | Engagement pattern familiar from Duolingo | Optimizes for engagement not learning; undermines the "real tutor" feel; creates pressure that conflicts with conversation naturalness | Intrinsic motivation: interesting conversations, visible progress in fluency, tutor that notices improvement |
| Rigid lesson structure / curriculum | Users want to know "what am I learning today" | Scripted lessons destroy the conversational feel that is this product's entire value; Speak's biggest complaint is lessons that feel repetitive and disconnected | Soft steering: tutor nudges toward topics or vocabulary without explicit lesson framing |
| Real-time error interruption | Feels like immediate feedback | Breaks conversation flow catastrophically; destroys the human tutor feel; research shows it also harms learning | Recasts (repeat correct form naturally mid-conversation) + async post-session summary |
| Kanji / writing practice | Natural extension of learning Japanese | Fundamentally different modality from voice; adds scope without serving the voice-first value prop at beginner level | Defer entirely; mention vocabulary may include kanji in transcript display only |
| Progress metrics dashboard | Users want to feel like they're advancing | Gamifies the wrong things; shifts attention from conversation quality to numbers; beginners can't accurately self-assess | Tutor verbally acknowledges improvement; occasional explicit "you've gotten much better at X" from tutor |
| Multiple tutor personas / characters | Variety feels engaging | Destroys continuity and relationship-building; every new persona resets the memory and rapport that IS the product | Single consistent tutor identity; relationship depth over variety |
| Per-message memory retrieval | More context = better responses (seemingly) | Adds 300-500ms to every turn; blows the 700ms latency budget; session-start retrieval is sufficient and already verified by Praktika | Session-start retrieval only; revisit if conversations feel context-blind mid-session |
| JLPT test prep mode | Obvious for Japanese learners | Optimizes for test performance not conversational fluency; attracts wrong usage pattern for this product's strength | Organic conversation builds JLPT vocabulary naturally; test prep can be a later phase add-on |
| Sycophantic positive feedback | Users like being praised | Destroys calibration; users stop trusting the tutor's praise; Speak's overly lenient speech recognition is specifically called out as a UX problem | Calibrated encouragement — acknowledge genuine progress, be honest about errors |

---

## Feature Dependencies

```
[Voice pipeline (VAD + STT + LLM + TTS)]
    └──required by──> All conversation features

[Voice pipeline]
    └──required by──> [Code-switching calibration]
                          └──required by──> [Beginner level calibration]

[Learner model (persistent store)]
    └──required by──> [Vocabulary exposure tracking]
    └──required by──> [Session continuity]

[Episodic memory (vector store)]
    └──required by──> [Tutor knows you personally]
    └──required by──> [Consistent tutor identity]
    └──required by──> [Cross-session context]

[Learner model] ──enhances──> [Episodic memory retrieval]
    (level estimate improves retrieval relevance)

[Tutor personality / system prompt]
    └──required by──> [Mixed initiative conversation]
    └──required by──> [Non-sycophantic feedback]
    └──required by──> [Code-switching calibration]

[Post-conversation feedback]
    └──enhanced by──> [Vocabulary exposure tracking]
    └──enhanced by──> [Session history in learner model]

[Error correction (recasts)]
    └──conflicts with──> [Real-time interruption]
    (choose one correction strategy; mixing them confuses the experience)
```

### Dependency Notes

- **Voice pipeline is the foundation**: Nothing else ships without it working end-to-end at <700ms. Build and validate pipeline before adding any memory or personality layers.
- **Learner model must exist before episodic memory adds value**: Retrieval relevance depends on knowing the learner's level and history. Implement the relational store first.
- **Tutor personality is a prerequisite, not an enhancement**: The system prompt determines whether the tutor is interesting to talk to. It should be iterated early, not added after the pipeline works.
- **Vocabulary tracking enhances but does not block**: Post-conversation feedback and memory work without it. Add tracking after the core loop is validated.

---

## MVP Definition

### Launch With (v1)

Minimum viable to test the "real person" hypothesis.

- [ ] Voice pipeline end-to-end (VAD, STT, LLM, TTS) under 700ms — without this, nothing else matters
- [ ] English/Japanese code-switching in tutor output calibrated for N5 beginner — core value prop
- [ ] Consistent tutor persona via system prompt — the "same person every time" feel
- [ ] Session-start memory retrieval (episodic + learner model) — what separates this from every other app
- [ ] Recasts not interruptions — correct error handling philosophy baked in from day one
- [ ] Live transcript display — basic UI; lets learner see what was said in Japanese
- [ ] Post-session summary written to learner model — enables next-session continuity

### Add After Validation (v1.x)

Add these once the core conversation loop feels right.

- [ ] Vocabulary exposure tracking with spaced reintroduction — trigger: conversations feel like they're not building on prior vocabulary
- [ ] Mixed initiative (tutor-initiated topic changes and follow-ups) — trigger: conversations feel reactive rather than led
- [ ] Richer post-session feedback (specific mistakes, suggested review) — trigger: user wants to review after sessions
- [ ] Learner level progression detection — trigger: current prompting feels calibrated wrong or needs updating

### Future Consideration (v2+)

Defer until v1 is validated and core is stable.

- [ ] Adaptive curriculum planner (background agent) — PROJECT.md explicitly defers this; adds complexity without proving value first
- [ ] Kanji / writing support — different modality; large scope
- [ ] Formal/casual register switching — beginner should focus on polite form only
- [ ] JLPT-aligned vocabulary tracking — layer on top of organic learning, not core to v1

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Voice pipeline (<700ms) | HIGH | HIGH | P1 |
| Code-switching calibration | HIGH | MEDIUM | P1 |
| Tutor persona / system prompt | HIGH | MEDIUM | P1 |
| Session-start memory retrieval | HIGH | HIGH | P1 |
| Recast-based error correction | HIGH | LOW | P1 |
| Live transcript | MEDIUM | LOW | P1 |
| Post-session summary to learner model | HIGH | MEDIUM | P1 |
| Vocabulary exposure tracking | MEDIUM | HIGH | P2 |
| Mixed initiative conversation | HIGH | MEDIUM | P2 |
| Richer post-session feedback | MEDIUM | MEDIUM | P2 |
| Level progression detection | MEDIUM | MEDIUM | P2 |
| Adaptive curriculum planner | MEDIUM | HIGH | P3 |
| Kanji/writing support | LOW (for v1 scope) | HIGH | P3 |
| JLPT test prep mode | LOW (wrong use case) | MEDIUM | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

| Feature | Speak | Duolingo (Video Call / Lily) | Praktika | Our Approach |
|---------|-------|------------------------------|----------|--------------|
| Voice conversation | Yes, structured roleplay + Free Talk | Yes, spontaneous with Lily character | Yes, goal-based daily conversation | Unstructured, tutor-led — no scenarios |
| Memory across sessions | No — each session is isolated | Shallow: post-call notes injected into next call | Yes — persistent memory layer; 24% Day-1 retention lift | Deep: vector store for episodic + relational for learner model |
| Tutor identity | Generic AI, no persistent character | Lily (named character, but generic personality) | Named personas but no persistent memory relationship | Single tutor, consistent across all sessions, remembers you |
| Code-switching | No — one language per session | No — target language only | No — target language only | Yes — English/Japanese mixed, calibrated to N5 level |
| Error correction | Post-session summary; over-lenient mid-session | Post-call feedback; not mid-conversation | Real-time corrections available | Recasts mid-conversation; async detailed feedback post-session |
| Beginner calibration | Poor — rigid lessons don't adapt | Moderate — adapts difficulty | Moderate — goal-based adaptation | Explicit level model; tutor adjusts Japanese density per level estimate |
| Sycophancy | High — praises everything, over-lenient ASR | Moderate | Moderate | Deliberately avoided; honest but encouraging |
| Rigid scripting | High — lesson format obvious | High — character follows scenario scripts | Moderate — goal-based but structured | None — soft steering only |
| Japanese-specific support | Yes (one of supported languages) | Yes (limited Android support as of research date) | Not confirmed for Japanese specifically | Japanese + English only; deep focus |

---

## Japanese-Specific Feature Notes

These are features or behaviors that matter specifically for Japanese learners and don't apply generically.

**Script system handling (confidence: MEDIUM):**
- Transcript display should show what the tutor said — if the tutor says a Japanese word, show it in hiragana/katakana (not romaji)
- Furigana above kanji is a future-phase feature; for v1, avoid kanji in tutor output entirely (N5 level doesn't need it)
- Romaji in tutor speech output is a crutch that hinders learning; tutor should use hiragana/katakana in text, Japanese in audio

**Polite form only (confidence: HIGH):**
- N5 beginners should learn exclusively in polite form (masu/desu style)
- Do not mix casual form — it confuses acquisition patterns
- This is already captured in PROJECT.md as out of scope for v1

**Cultural context (confidence: MEDIUM):**
- A real Japanese tutor provides cultural context alongside language — when to bow, when to use which phrasing
- AI tutors consistently fail here; it's a gap worth closing over time but not for v1
- Defer: can emerge naturally in conversation from a well-prompted tutor

**Particle and verb conjugation error correction (confidence: MEDIUM):**
- Japanese errors are structural in ways different from European languages — particles, verb endings, word order
- Recasts are particularly valuable for particle errors (は vs が, に vs で) because explicit metalinguistic correction derails flow
- Tutor should model correct particle use naturally, not explain particle theory unless asked

---

## Sources

- [Speak App Review 2026 — LanguaTalk](https://languatalk.com/blog/speak-app-review/) — MEDIUM confidence; independent review, corroborated by App Store patterns
- [Duolingo Video Call Feature](https://blog.duolingo.com/video-call/) — HIGH confidence; official Duolingo blog
- [Praktika case study — OpenAI](https://openai.com/index/praktika/) — HIGH confidence; official source; 24% Day-1 retention from memory system
- [Best AI Language Speaking Practice Apps 2026 — Talkio AI](https://www.talkio.ai/blog/best-ai-language-speaking-practice-apps-in-2026) — LOW confidence; vendor-written, comparative claims not independently verified
- [I Built an AI Language Tutor — DEV Community](https://dev.to/pocket_linguist/i-built-an-ai-language-tutor-heres-what-i-learned-about-nlp-1656) — MEDIUM confidence; practitioner experience, specific latency and pedagogy data
- [Best AI for Language Learning 2026 — LanguaTalk](https://languatalk.com/blog/whats-the-best-ai-for-language-learning/) — MEDIUM confidence; independent review site
- [Best AI Japanese Learning Apps — LanguaTalk](https://languatalk.com/blog/how-to-learn-japanese-with-ai/) — MEDIUM confidence; Japanese-specific, independent
- [LLM Position Paper: Foreign Language Education](https://arxiv.org/html/2502.05467v1) — MEDIUM confidence; academic, general findings about LLM tutors
- [Stateful AI Tutor with Long-Term Memory — MarkTechPost](https://www.marktechpost.com/2026/02/15/a-coding-implementation-to-design-a-stateful-tutor-agent-with-long-term-memory-semantic-recall-and-adaptive-practice-generation/) — MEDIUM confidence; recent (Feb 2026), implementation-focused
- [Code-Switching in Japanese Language Classroom — ResearchGate](https://www.researchgate.net/publication/340481014_Analysis_of_Code-Switching_in_Japanese_Language_Classroom) — MEDIUM confidence; academic research on code-switching patterns

---

*Feature research for: Voice-first AI Japanese language tutor*
*Researched: 2026-03-02*
