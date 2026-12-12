import { Box } from "@mui/material";
import { type ComponentProps, memo, useId } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

function ReplyLink({ href, children, ...props }: ComponentProps<"a">) {
  if (!href) return children;
  return (
    <a
      {...props}
      href={href}
      target={href.startsWith("#") ? undefined : "_blank"}
      rel="noreferrer"
    >
      {children}
    </a>
  );
}

const components: Components = {
  a: ({ node: _node, ...props }) => <ReplyLink {...props} />,
  img: ({ src, alt }) => (
    <ReplyLink href={src}>{alt || "画像を開く"}</ReplyLink>
  ),
  pre: ({ children }) => (
    <Box role="region" aria-label="コードブロック" tabIndex={0}>
      <pre>{children}</pre>
    </Box>
  ),
  table: ({ children }) => (
    <Box role="region" aria-label="表" tabIndex={0}>
      <table>{children}</table>
    </Box>
  ),
};

export const AgentReply = memo(function AgentReply({ text }: { text: string }) {
  const id = useId();
  return (
    <Box
      sx={{
        minWidth: 0,
        fontSize: 14,
        lineHeight: 1.7,
        overflowWrap: "anywhere",
        "& :is(p, ul, ol, blockquote, hr, [role=region])": { my: 1 },
        "& :is(h1, h2, h3, h4, h5, h6)": {
          mt: 1.5,
          mb: 0.5,
          fontSize: "1em",
          fontWeight: 700,
          lineHeight: 1.4,
        },
        "& h1": { fontSize: "1.25em" },
        "& h2": { fontSize: "1.125em" },
        "& p": { whiteSpace: "pre-line" },
        "& :is(ul, ol)": { pl: 3 },
        "& .task-list-item": { listStyle: "none" },
        "& blockquote": {
          mx: 0,
          pl: 1.5,
          borderLeft: 2,
          borderColor: "divider",
          color: "text.secondary",
        },
        "& hr": { border: 0, borderTop: 1, borderColor: "divider" },
        "& a": { color: "primary.main", textUnderlineOffset: "0.15em" },
        "& [role=region]": { overflowX: "auto" },
        "& :is(a, [role=region]):focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 2,
        },
        "& pre": {
          m: 0,
          p: 1.25,
          width: "max-content",
          minWidth: "100%",
          boxSizing: "border-box",
          bgcolor: "grey.100",
          borderRadius: 0.5,
        },
        "& :is(pre, code)": { fontFamily: "ui-monospace, monospace" },
        "& :not(pre) > code": {
          px: 0.5,
          py: 0.125,
          bgcolor: "grey.100",
          borderRadius: 0.25,
        },
        "& table": {
          width: "100%",
          borderCollapse: "collapse",
          overflowWrap: "normal",
        },
        "& :is(th, td)": {
          px: 1,
          py: 0.5,
          border: 1,
          borderColor: "divider",
          verticalAlign: "top",
        },
        "& th": { bgcolor: "grey.100" },
        "& > :first-child": { mt: 0 },
        "& > :last-child": { mb: 0 },
      }}
    >
      <Markdown
        components={components}
        remarkPlugins={[remarkGfm]}
        remarkRehypeOptions={{
          clobberPrefix: `agent-${id}-`,
          footnoteLabel: "脚注",
        }}
        skipHtml
      >
        {text}
      </Markdown>
    </Box>
  );
});
