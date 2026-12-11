# Language and translation

## Faithful

The translation says what the original says, in the same order: one paragraph, heading, list item and quote for each one in the original. Opinions keep their strength, doubts stay doubts, praise stays at the same level. Anything unclear becomes a question to the owner.

Unchanged: names of people, brands, products, events and places; numbers, prices and units; links; the meaning of quotes. Product and collection names stay in their original language. Quotes from people are translated closely, and never improved.

If the original is English, the same rules apply for Romanian: full diacritics with comma below (ș, ț), „…” quotation marks, informal *tu* as in the existing articles.

## The author's voice

An architect writing to people who love interiors: first person, warm, observant, precise about materials and light.

| Trait | Original | Translation |
|---|---|---|
| Dry little jokes, often in brackets | *cea mai înaltă invitată a ediției, la propriu* | *the tallest guest of the edition, quite literally* |
| One-line paragraphs | *Apoi lucrurile au crescut organic.* | *Then things grew organically.* |
| Speaks to the reader directly | *Trebuie să ieși în fața oamenilor* | *You have to step out in front of people* |
| Personal opinion, openly said | *mi s-a părut enormă* | *felt enormous to me* |
| Italian touches | *Ecco* | *Ecco* |

Each article has its own temperature: an event report is chatty, a brand spotlight calmer, an interview belongs to the person speaking. Read two published articles of the same category, in both languages, before translating.

## Conventions

- American spelling (color, favorite, center), which most published articles use
- Dates: `30 October 2026` / `30 octombrie 2026`
- Numbers: `10,000` / `10.000`
- *Milano Design Week*, *Salone del Mobile*, *DECO Days* and *BIFE-SIM* stay as they are. The city is *Milano* where the author uses it as part of the atmosphere, otherwise *Milan*

| Romanian label | English label |
|---|---|
| Brand Spotlight | Brand Spotlight |
| Reportaj de eveniment | Event Coverage |
| Interviu | Interview |
| Jurnal de eveniment | Event Journal |
| Pre-reportaj | Pre-coverage |

## Two passes

**Pass 1, natural language.** Read the translation alone, without the original. Rewrite sentences that only make sense as Romanian in disguise. Example: *vine cu un suflu nou* is *brings something fresh*, where *comes with a fresh breath* is word for word and wrong.

**Pass 2, humanizer.** Run the `humanizer` skill on the **translation only**, in embedded mode, with the original as the writing sample and these limits, which win over its own rules:

- Remove a pattern only if the translation introduced it. Contrasts (*nu X, ci Y*), groups of three, short closing lines and dashes that are in the original are the author's style and stay.
- Same paragraphs, same facts, same order. Nothing is added, merged or cut.
- At most as many dashes (—) as the original.

Without that skill, do the pass by hand: look for dashes, sales words (*stunning, nestled, showcase, elevate, testament*), and *-ing* phrases at the end of sentences that the original does not have.

Afterwards compare with the original once more, sentence by sentence. For the original, the humanizer's patterns only serve to find passages to report (SKILL.md, step 2). Its text changes only where the owner approved the exact wording.
