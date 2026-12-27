"use client";

import { useRef, useState, type ReactNode } from "react";

/**
 * 代码块：右上角复制按钮。
 * 复制的是 pre 的 textContent（纯代码），不是 innerHTML（带高亮标签）。
 */
export function CodeBlock({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  /** 把代码文本复制到剪贴板并显示成功状态。 */
  async function copyCode() {
    const text = preRef.current?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 非安全上下文（http 内网地址）可能没有 clipboard API，给个降级选择。
      const range = document.createRange();
      if (preRef.current) {
        range.selectNodeContents(preRef.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        document.execCommand("copy");
        selection?.removeAllRanges();
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="relative">
      <pre
        ref={preRef}
        className={`overflow-x-auto rounded-lg bg-muted p-3 pr-16 text-xs leading-relaxed ${className ?? ""}`}
      >
        {children}
      </pre>
      <button
        type="button"
        onClick={copyCode}
        className="absolute right-2 top-2 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
      >
        {copied ? "已复制" : "复制"}
      </button>
    </div>
  );
}
