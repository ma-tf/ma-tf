# m4t.tf

A personal website that publishes its content twice: as pages for people, and as a
discovery surface for agents. This glossary names the concepts of that surface.

## Language

Terms for the header, footer and other chrome are in
[GLOSSARY-chrome.md](GLOSSARY-chrome.md); terms for the sphere flight are in
[GLOSSARY-flight.md](GLOSSARY-flight.md); terms for the photography dialog are
in [GLOSSARY-photography.md](GLOSSARY-photography.md); terms for the greeting
are in [GLOSSARY-greeting.md](GLOSSARY-greeting.md).

### Content

**Page**:
An HTML document written for a human reader.
_Avoid_: resource, route

**Homepage**:
The page at `/`, whose titles open the sections.
_Avoid_: index, landing page

**Section page**:
The top page of one of the sections the homepage titles open; Blog's posts are its
subpages.
_Avoid_: title page, category

**Section view**:
A page that changes what a section page shows without going deeper, such as a Blog
tag page or a single vignette; it shares its section's sphere.
_Avoid_: subpage

**Supplementary page**:
A page about the site or its owner, outside the sections: About, CV, Contact,
Privacy or Developers.
_Avoid_: side page, sideways page

**Page inventory**:
The single list of the site's pages, their kinds and places, from which the agent
guide, the sitemap, the decision gate, the site's links, the homepage titles, page
accents and sphere flights derive.
_Avoid_: page list, route table

**Fragment**:
A decorative, seeded block of text that types in and fades out across the homepage.
Hovering a section title swaps the layer for up to three of that section's fragments.
_Avoid_: random text, lorem block

**Entrance**:
The motion that brings a page's content in on load; it waits for a sphere flight
to land, and reduced motion, a skip or a revisit suppress it.
_Avoid_: intro, page-load animation

**Scripted entrance**:
An entrance driven by script rather than CSS, such as the typewriter or the
title resolve; a skip finishes it at once.
_Avoid_: JS animation

**Load sequence**:
The homepage entrance in which section title text flickers in one title after another
in an alien font, then resolves letter by letter, after which fragments start. Titles'
backgrounds and decorations stay put.
_Avoid_: intro, splash

**Resolve**:
The sweep that turns alien glyphs into readable letters one at a time, left to right,
each scrambling through random glyphs before it settles; titles resolve at the end of
the load sequence, and each fragment once it has typed in.
_Avoid_: decode, decrypt, unscramble

**Cut line**:
A line of text cropped so only its top or bottom quarter shows, drifting across the
homepage background.
_Avoid_: glyph, marquee, ticker

**Section sphere**:
The wireframe sphere a section's pages sit in, one per section on a circle ahead of
the homepage's sphere; all look alike, and the section's content tells them apart.
_Avoid_: section globe, orb, planet

**Page accent**:
The colour of a page's section, taken from that section's homepage wash
(emerald, plum, ember, blue, cyan or taupe); pages outside those sections have none.
_Avoid_: theme colour, brand colour, `--accent`

**Discovery resource**:
A machine-readable artefact the site publishes at a fixed path.
_Avoid_: endpoint, file, document

**Resource catalogue**:
The single list of discovery resources the site publishes.
_Avoid_: registry, manifest

**Canonical resource**:
A discovery resource served at its own path in its declared media type, as opposed
to one of its other forms.
_Avoid_: original, source

**Markdown twin**:
The markdown form of a page or discovery resource.
_Avoid_: markdown copy, md version

**Section guide**:
A discovery resource that indexes one area of the site, such as its writing or
machine-readable surface, so an agent can fetch scoped context instead of the
whole site.
_Avoid_: subsection llms, partial index, section llms.txt

### Audience

**Agent**:
A machine consumer that reads the discovery surface to answer questions about the
site's owner.
_Avoid_: bot, crawler, user

**Agent Skill**:
A capability document the site publishes for agents.
_Avoid_: tool, plugin, prompt

**Agent capability**:
An action the site publishes for agents to invoke, as opposed to a discovery
resource to read.
_Avoid_: endpoint, API, tool

### Ask

**Ask**:
A visitor's question to the site, answered from its published content rather than
from open-ended model knowledge.
_Avoid_: query, prompt, chat

**Decision gate**:
The stage of an ask that decides whether the question is answerable from published
content and which content answers it, before any prose is written.
_Avoid_: router, classifier, filter

**Answerer**:
The stage of an ask that writes the prose from the content the decision gate
selected.
_Avoid_: generator, model, completion

**Ask corpus**:
The markdown twins of the site's pages, tagged with the invisible Ask tags, that
the decision gate selects from.
_Avoid_: page list, index, vector store
