import type { ComponentProps } from "react";

import { Link } from "@components/link";
import { DevelopersCard } from "@features/developers/developers";
import { mcpPath, siteUrl } from "@features/discovery/catalog";
import { buildMcpServerCard } from "@features/discovery/documents/mcp-server-card";

const mcpServerCardPath = "/.well-known/mcp/server-card.json";

export function McpServerConnection({ className, ...props }: ComponentProps<"div">) {
  const card = buildMcpServerCard();
  const rows = [
    {
      key: "endpoint",
      value: <Link href={mcpPath}>{`${siteUrl}${mcpPath}`}</Link>,
      note: "endpoint, POST only",
    },
    {
      key: "transport",
      value: card.transport,
      note: `transport, revision ${card.protocolVersion}`,
    },
    {
      key: "card",
      value: <Link href={mcpServerCardPath}>{mcpServerCardPath}</Link>,
      note: "server card",
    },
    { key: "name", value: `${card.name} ${card.version}`, note: "server name and version" },
  ];

  return (
    <DevelopersCard data-parallax={30} className={className} {...props}>
      <div
        data-parallax={10}
        className="relative flex flex-col px-4 pt-6 pb-4 text-base leading-relaxed md:px-2 md:pt-4 md:pb-2 md:text-xs"
      >
        <h2 className="absolute top-0 left-4 -mt-2 text-xs font-semibold tracking-wider uppercase md:left-2 md:animate-fade-up md:animation-delay-2900">
          Connection
        </h2>
        <ul className="flex flex-col gap-1.5 md:animate-fade-up md:animation-delay-3500">
          {rows.map(({ key, value, note }) => (
            <li key={key}>
              {value}
              <span className="text-muted-foreground"> — {note}</span>
            </li>
          ))}
        </ul>
      </div>
    </DevelopersCard>
  );
}
