import { ProjectRowBody, ProjectRowTopic } from "@features/projects/projects";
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
});
