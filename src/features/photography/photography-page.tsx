import type { ReactNode } from "react";

import { NavButton } from "@components/nav-button";
import {
  Photography,
  PhotographyCameras,
  PhotographyContent,
  PhotographyDescription,
  PhotographyGrid,
  PhotographyHeader,
  PhotographyTitle,
} from "@features/photography/photography";

export function PhotographyPage({ children }: { children: ReactNode }) {
  return (
    <Photography>
      <PhotographyHeader>
        <PhotographyTitle className="animate-fade-in">
          photography
          <span className="animate-fade-in text-ember-600 animation-delay-700 dark:text-ember-400">
            .
          </span>
        </PhotographyTitle>
        <nav className="flex w-fit flex-col items-stretch gap-1" aria-label="Section navigation">
          <NavButton href="/" className="animate-fade-up animation-delay-250">
            Home
          </NavButton>
          <NavButton href="/blog" className="animate-fade-up animation-delay-325">
            Blog
          </NavButton>
          <NavButton href="/projects" className="animate-fade-up animation-delay-400">
            Projects
          </NavButton>
          <NavButton href="/vignettes" className="animate-fade-up animation-delay-475">
            Vignettes
          </NavButton>
          <NavButton href="/graphics" className="animate-fade-up animation-delay-550">
            Graphics
          </NavButton>
          <NavButton href="/music" className="animate-fade-up animation-delay-625">
            Music
          </NavButton>
        </nav>
      </PhotographyHeader>
      <PhotographyContent>
        <PhotographyDescription>
          <p data-fold="" className="animate-fade-up-16/300 animation-delay-650">
            In my spare time I am an amateur photographer. My photography is in both digital and
            film formats. I have collected many cameras over the last few years. The cameras I use
            include:
          </p>
          <ul>
            <li data-fold="" className="animate-fade-up-16/300 animation-delay-800">
              a <span className="text-ember-600 italic dark:text-ember-400">Canon EOS-1V</span> as
              my primary camera with swappable lenses;
            </li>
            <li data-fold="" className="animate-fade-up-16/300 animation-delay-875">
              an{" "}
              <span className="text-ember-600 italic dark:text-ember-400">
                Olympus mju mini Digital
              </span>{" "}
              for when I want retro digital shots;
            </li>
            <li data-fold="" className="animate-fade-up-16/300 animation-delay-950">
              a <span className="text-ember-600 italic dark:text-ember-400">Ricoh Mirai</span> when
              I need an all rounder bridge camera.
            </li>
          </ul>
          <p data-fold="" className="animate-fade-up-16/300 animation-delay-1050">
            Each one covers a use case of mine, and they have served me well so far.
          </p>
          <p data-fold="" className="animate-fade-up-16/300 animation-delay-1150">
            I am drawn to quiet, overlooked spaces; underground passages, stairwells, empty
            stations, and the city in early morning fog. The places most people pass through without
            looking are often the ones with the most interesting geometry and light.
          </p>
          <p data-fold="" className="animate-fade-up-16/300 animation-delay-1250">
            There is a particular satisfaction in film that digital does not quite give me. Every
            frame costs something, so each one has to be intentional, and the anticipation of
            waiting for a roll to come back is part of the appeal.
          </p>
          <PhotographyCameras />
        </PhotographyDescription>
        <PhotographyGrid>{children}</PhotographyGrid>
      </PhotographyContent>
    </Photography>
  );
}
