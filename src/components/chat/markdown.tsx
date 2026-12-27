import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";

import { CodeBlock } from "./code-block";

/** 助手回复的 Markdown 渲染：代码高亮 + 复制按钮。 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose prose-neutral max-w-none text-sm leading-relaxed prose-pre:bg-transparent prose-pre:p-0">
      <ReactMarkdown
        rehypePlugins={[rehypeHighlight]}
        components={{
          /** 覆盖 Markdown 原生 pre 标签，交给 CodeBlock 渲染。 */
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
