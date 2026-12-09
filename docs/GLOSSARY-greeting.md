# m4t.tf greeting

Terms for the greeting that opens the site. The rest of the language is in
[GLOSSARY.md](GLOSSARY.md).

## Language

**Greeting**:
The title card a browser sees the first time it shows the homepage: a header
photograph, the site's name and version, and an Enter button. It also stands
alone at `/greeting`.
_Avoid_: splash, intro, landing page, separator

**Greeting overlay**:
The greeting laid over the homepage, which stays rendered, hydrated and inert
behind it and whose entrance waits until Enter dismisses it.
_Avoid_: modal, popup

**Greeted**:
The stored mark that this browser has passed the greeting; a shift-click replay
forgets it.
_Avoid_: seen, dismissed
