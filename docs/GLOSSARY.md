# m4t.tf

A personal website that publishes its content twice: as pages for people, and as a
discovery surface for agents. This glossary names the concepts of that surface.

## Language

### Content

**Page**:
An HTML document written for a human reader.
_Avoid_: resource, route

**Homepage**:
The page at `/`, whose titles open the sections.
_Avoid_: index, landing page

**Section page**:
The top page of one of the six sections the homepage titles open; Blog's posts are
its subpages.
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
The single list of the site's pages and their kinds that the agent guide, the
sitemap and the decision gate derive their page lists from.
_Avoid_: page list, route table

**Fragment**:
A decorative, seeded block of text that types in and fades out across the homepage,
cycling a section's copy while its title is hovered.
_Avoid_: random text, lorem block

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
The wireframe sphere a section's pages sit in, one of six on a circle ahead of the
homepage's sphere; all look alike, and the section's content tells them apart.
_Avoid_: section globe, orb, planet

**Sphere flight**:
The page transition that flies between the spheres of two pages, whichever link
was used: forward or back between spheres, a section pan or a sideways flight.
_Avoid_: zoom, warp, page turn

**Sideways flight**:
The sphere flight to a supplementary page, between two, or from one to any page:
the camera pulls back to show the whole sphere, pans to the one beside it and
pushes in.
_Avoid_: slide, pan transition

**Section pan**:
The sphere flight between two sections: pull back, pan across the ring from one
section sphere to the other, push in.
_Avoid_: slide, swipe

**Page scrollbar**:
The overlay rail and steel plate thumb drawn at the right edge on desktop in
place of the native scrollbar, so that it takes no page width.
_Avoid_: custom scrollbar, scroll indicator

**Page accent**:
The colour of a page's section, taken from that section's homepage wash
(emerald, plum, ember, blue or taupe); pages outside those sections have none.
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
