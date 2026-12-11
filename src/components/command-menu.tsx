import type { AnimatedIconHandle } from "@components/icons/animated-icon";

import { MagnifyingGlass as MagnifyingGlassAnimated } from "@components/icons/magnifying-glass";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@components/ui/command";
import { Toaster, toast } from "@components/ui/toast";
import { useOpenSfx } from "@hooks/use-open-sfx";
import { COMMAND_MENU_OPEN_EVENT } from "@lib/command-menu";
import { cvPath, cvPdfPath } from "@lib/cv";
import { ownerName } from "@lib/owner";
import {
  EnvelopeSimpleIcon,
  FilePdfIcon,
  GithubLogoIcon,
  LinkedinLogoIcon,
  MoonIcon,
  RssIcon,
} from "@phosphor-icons/react";
import { toggleTheme } from "@stores/theme";
import { navigate } from "astro:transitions/client";
import { useEffect, useRef, useState } from "react";

type CommandMenuLink = { label: string; href: string };

type CommandMenuProps = {
  pages: CommandMenuLink[];
  email: string;
  github: string;
  linkedin?: string | undefined;
};

type CommandMenuTriggerProps = {
  onOpen: () => void;
};

function showToast(options: Parameters<typeof toast.add>[0]) {
  toast.add(options);
}

function CommandMenuTrigger({ onOpen }: CommandMenuTriggerProps) {
  const glass = useRef<AnimatedIconHandle>(null);

  return (
    <button
      type="button"
      onClick={onOpen}
      data-sfx="hover"
      data-sfx-enter="hover"
      onMouseEnter={() => glass.current?.play()}
      onMouseLeave={() => glass.current?.stop()}
      aria-label="Open command palette"
      title="Search (Ctrl+K)"
      className="grid h-full cursor-pointer place-items-center px-1.5 text-muted-foreground transition-colors duration-150 hover:text-foreground dark:text-background/80 dark:hover:text-background"
    >
      <MagnifyingGlassAnimated ref={glass} trigger="none" size={12} weight="bold" />
    </button>
  );
}

const hoverSfx = { "data-sfx": "hover", "data-sfx-enter": "hover" } as const;

export function CommandMenu({ pages, email, github, linkedin }: CommandMenuProps) {
  const cvListed = pages.some(({ href }) => href === cvPath);
  const [open, setOpen] = useState(false);
  useOpenSfx(open);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };

    const onOpen = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_MENU_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_MENU_OPEN_EVENT, onOpen);
    };
  }, []);

  const goTo = (href: string) => {
    setOpen(false);

    if (/^https?:\/\//.test(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    void navigate(href);
  };

  const emailToastTitle = (label: string) => (
    <span className="block whitespace-nowrap">
      {label}{" "}
      <a
        href={`mailto:${email}`}
        className="text-steel-600 underline underline-offset-2 hover:text-steel-400 dark:text-steel-400 dark:hover:text-steel-200"
      >
        {email}
      </a>
    </span>
  );

  const copyEmail = async () => {
    setOpen(false);

    try {
      await navigator.clipboard.writeText(email);
      showToast({ title: emailToastTitle("Email copied"), type: "success" });
    } catch {
      showToast({ title: emailToastTitle("Couldn't copy email"), type: "error" });
    }
  };

  const copyRss = async () => {
    setOpen(false);

    try {
      await navigator.clipboard.writeText(new URL("/rss.xml", window.location.origin).href);
      showToast({ title: "RSS link copied", type: "success" });
    } catch {
      showToast({ title: "Couldn't copy RSS link", type: "error" });
    }
  };

  const downloadCv = () => {
    setOpen(false);

    const link = document.createElement("a");
    link.href = cvPdfPath;
    link.download = `${ownerName.replaceAll(" ", "-")}-CV.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
  };

  const toggle = () => {
    setOpen(false);
    toggleTheme();
  };

  return (
    <Toaster>
      <CommandMenuTrigger onOpen={() => setOpen(true)} />
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Search pages and actions..." />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Pages">
              {pages.map((page) => (
                <CommandItem
                  {...hoverSfx}
                  key={page.href}
                  value={`${page.label} ${page.href}`}
                  onSelect={() => goTo(page.href)}
                >
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Actions">
              <CommandItem {...hoverSfx} value="Toggle theme" onSelect={toggle}>
                <MoonIcon />
                Toggle theme
              </CommandItem>
              <CommandItem {...hoverSfx} value="Copy email address" onSelect={copyEmail}>
                <EnvelopeSimpleIcon />
                Copy email
              </CommandItem>
              {cvListed && (
                <CommandItem {...hoverSfx} value="Download CV as PDF" onSelect={downloadCv}>
                  <FilePdfIcon />
                  Download CV
                </CommandItem>
              )}
              <CommandItem {...hoverSfx} value="Copy RSS feed link" onSelect={copyRss}>
                <RssIcon />
                RSS feed
              </CommandItem>
              <CommandItem {...hoverSfx} value="Open GitHub profile" onSelect={() => goTo(github)}>
                <GithubLogoIcon />
                GitHub
              </CommandItem>
              {linkedin && (
                <CommandItem
                  {...hoverSfx}
                  value="Open LinkedIn profile"
                  onSelect={() => goTo(linkedin)}
                >
                  <LinkedinLogoIcon />
                  LinkedIn
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </Toaster>
  );
}
