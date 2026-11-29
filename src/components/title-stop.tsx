import { cn } from "cn";

export function TitleStop({ className }: { className?: string }) {
  return <span className={cn("text-page-accent", className)}>.</span>;
}
