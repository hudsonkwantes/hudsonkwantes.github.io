# Spoon workshop: consolidated notes

Source: `kwantes_gate_2 copy.pdf` ("gate 2: understanding analog", 11.24.24, 27 slides)
and three audio clips from the workshop (`spooon 1 samp`, `spoon 2 sound`, `spoon 3 sound`).

Status markers: **[keep]** still true and useful · **[check]** might be outdated, your call ·
**[archive]** true at the time but superseded by later thinking.

---

## 1. Where the workshop came from (end of research)

- **[keep]** Starting question: *"what modern value lies in the outdated technology of analog synthesizers?"* (slide 2)
- **[keep]** Method so far: compared, analyzed and visualized the evolution of musical
  instrument technology and the characteristics each embodies. (slide 2)
- **[archive]** Value proposition at this point: *"the gain of sensory knowledge through
  direct interactions with technology."* (slide 3) The workshop later refines this (see 5).
- **[keep]** *"the tool as an extension of the body; electricity at our fingertips."* (slide 4)
  Technology valued not only as a means to an end, but for what it teaches through
  direct physical interaction.
- Two next steps (slides 5, 8):
  1. Are there market examples that manifest this value?
  2. How can the theory be tested with real users?

## 2. Korg Berlin (decided: inspiration for spoon 2 only, not a market reference)

- **[archive]** Korg Berlin's acoustic synthesis instrument, phase8: an acoustic voice
  (mechanical resonators) combined with analog and digital processing. (slides 6–7)
  The deck says "not yet commercially available"; that has likely changed since.
- **[keep]** Quote, Tatsuya Takahashi, CEO, Korg Berlin: *"it's very raw, it's very alive and
  it's very responsive to your expression, and i think that makes a good instrument."*
- **[keep]** Role in the project (only use on the site): inspiration for spoon 2 (the analog spoon
  is "inspired by korg berlin's acoustic-synth developments").

## 3. The workshop

**Question shift** (slide 10)
- from: the gain of sensory knowledge through direct interactions with technology
- to: **how do musical objects shape user experiences when placed in different material and
  technological contexts?**

**The object and its contexts** (slides 11–12)
- **spoon 1, acoustic:** a spoon fitted with a wooden handle. The primitive example of musical
  instrument technology, from folk music practice.
- **spoon 2, analog:** an electromagnet and piezo microphone turn tiny vibrations into audio.
- **spoon 3, digital:** a pre-recorded sampler, looper and delay built with p5.js and HTML.
  (Playable on the site.)

**Measures** (slide 13)
- exploration (toy) → sensorial qualities
- performance (tool) → musical qualities

**Structure** (slide 14)
1. introduction
2. exploration with the instrument
3. musical task: convey an emotion through a short improvisation
4. preparation
5. performance
6. debrief + interview

**Documentation** (slide 15): physical interactions and audio recorded at every step.

**Engagement** (slide 16): 3 formal participants completed the sessions; 30+ people
interacted informally.

## 4. Findings

**spoon 1, acoustic** (slide 17)
- environmental support: table top, knuckles, shirt buttons
- starting from foundations: learning to play; "what can I do > what can it do"
- "metaphysical weight": heavy and robust; frustrating in the best way; *"opened my mind."*

**spoon 2, analog** (slide 18)
- sound as movement: sounds from a → b are transient; unpredictability in movement
- sensitivity awareness: fingers → control; fragility and fine motor
- the giving instrument: reliance on tool > body; greater diversity of sound

**spoon 3, digital** (slide 19)
- singular control: hands become cursor; multitasking inhibited
- prioritizing visual feedback: numeric values > musical interface
- *"i feel like the computer is the instrument, not the spoon."*

**Quantitative** (slide 20)
- **[check]** Engagement with the analog spoon lasted on average **4× longer** than with the
  acoustic or digital spoons, in both exploration and performance. With 3 formal participants,
  consider phrasing it as an observed trend rather than a statistic on the public site.

**Overall** (slides 21–24)
- Broadly favourable to the analog value proposition: hands-on, responsive and direct, the
  preferred experience for most participants.
- **But** the characteristics behind the proposition did not distinguish analog from its
  acoustic predecessor: both are tactile. So where did they differ?
- "Tool as an extension of the body" was originally folded into "sensory knowledge". In
  practice the *extension* behaved differently between technologies.
- Acoustic: dependency on the tool was replaced by reliance on the player's own actions,
  which frustrated most participants.
- Analog: those frustrations didn't appear; it rated highest because it **redistributed
  effort in proportion to the musicality it gave back**: *"70 > 30 reliance of tool > body."*

## 5. Key takeaway → what came next (decided: slide 25 is the leading direction)

- from: the gain of sensory knowledge through direct interactions with technology
- to: **the sensory interactions that mediate human agency and technological capability.**
  (slide 25)
- Next question (slide 26): *if a synthesizer's technological function stays constant, how do
  experiences change when agency is manipulated?*
  → This leads into stage 03 and the two synths. (Your call whether to say it this directly.)

---

## Draft text for the site: 02 spoon workshop

Target: 40–70 words. Two options:

**A (story-first, ~60 words)**
> One object, three technologies: an acoustic spoon, an analog spoon that turns tiny
> vibrations into sound, and a digital spoon built in p5.js. Participants explored each, then
> improvised to convey an emotion. The analog spoon held attention longest — not because it
> was more tactile, but because it shared the effort: "70/30, tool to body."

**B (finding-first, ~55 words)**
> The workshop tested whether analog's value lies in hands-on, sensory knowledge. Across three
> versions of a spoon (acoustic, analog and digital) the analog one was preferred, but touch
> alone didn't explain why. What mattered was how effort was shared between player and
> instrument, which reframed the thesis around agency.

## On the site now

Sections 3 and 4 are written into the spoon workshop stage's dropdown on the thesis page
(`thesis/index.html`), as short text blocks between the images
("the sessions", "findings", "what it changed"). The "4× longer" figure is
left out (phrased as "held attention longest"); add it back if you want the number.

The stage's visible description is the research question, ending "The object was a spoon,
built three ways." Each spoon then has its own short note in the dropdown, next to its photos,
with its session recording underneath (copied to `thesis/audio/spoon{1,2,3}-session.mp3`).
Drafts A and B are unused.

## Still open

1. Any other outdated statements?
