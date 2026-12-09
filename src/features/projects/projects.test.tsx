import {
  ProjectRow,
  ProjectRowBody,
  ProjectRowTopic,
  ProjectsContent,
  ProjectsHeader,
  ProjectsNavigation,
  ProjectsTitle,
} from "@features/projects/projects";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const delayOf = (html: string) => Number(/--delay:(\d+)ms/.exec(html)?.[1]);

describe("Projects", () => {
  it("shows a description when its typing starts", () => {
    const html = renderToStaticMarkup(<ProjectRowBody>text</ProjectRowBody>);

    expect(delayOf(html)).toBe(3050);
    expect(Number(/data-typewriter-delay="(\d+)"/.exec(html)?.[1])).toBe(delayOf(html));
  });

  it("holds a topic's text until its description is due to type", () => {
    const body = renderToStaticMarkup(<ProjectRowBody>text</ProjectRowBody>);
    const topic = renderToStaticMarkup(
      <ProjectRowTopic index={0} position={0}>
        topic
      </ProjectRowTopic>,
    );

    expect(delayOf(topic)).toBe(delayOf(body));
  });

  it("fades the title and each section link up", () => {
    const title = renderToStaticMarkup(<ProjectsTitle>projects</ProjectsTitle>);
    const nav = renderToStaticMarkup(<ProjectsNavigation />);

    expect(title).toContain("animate-fade-up");
    expect(nav).toContain("animate-fade-up");
    expect(`${title}${nav}`).not.toContain("animate-fade-in");
    expect([...nav.matchAll(/--delay:(\d+)ms/g)].map(([, ms]) => Number(ms)).slice(0, 2)).toEqual([
      650, 700,
    ]);
  });

  it("settles the header, the rows and the leading separator when out of view", () => {
    const settles = /^<(div|span|article) [^>]*data-fold="settle"/;
    const content = renderToStaticMarkup(<ProjectsContent />);

    expect(renderToStaticMarkup(<ProjectsHeader />)).toMatch(settles);
    expect(renderToStaticMarkup(<ProjectRow separatorStep={1} />)).toMatch(settles);
    expect(content.slice(content.indexOf("<span"))).toMatch(settles);
  });
});
