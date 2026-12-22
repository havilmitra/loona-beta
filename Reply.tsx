import React from "react";
import Markdown from "react-markdown";
import { splitSummary } from "./conversation.mjs";

const allowed = [
  "p",
  "strong",
  "em",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "br",
  "hr",
  "code",
  "pre",
];
function Heading({ children }: any) {
  return <h3>{children}</h3>;
}
const components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
};
function Text({ value }: { value: string }) {
  return (
    <Markdown
      allowedElements={allowed}
      skipHtml
      unwrapDisallowed
      components={components}
    >
      {value}
    </Markdown>
  );
}
export function Reply({ text }: { text: string }) {
  const { body, summary } = splitSummary(text);
  const formatted = body.replace(/^(["“][^\n]+["”])\s*$/gm, "> $1");
  return (
    <div className="reply">
      {summary && (
        <aside aria-label="TL;DR">
          <b>TL;DR</b>
          <Text value={summary} />
        </aside>
      )}
      <Text value={formatted} />
    </div>
  );
}
