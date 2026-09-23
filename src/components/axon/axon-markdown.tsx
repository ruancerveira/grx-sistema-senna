"use client";

import React, { useMemo } from "react";

interface AxonMarkdownProps {
  readonly content: string;
  readonly className?: string;
}

function cleanExecutiveText(text: string): string {
  if (!text) return text;
  return text
    .replace(/\s*\([a-zA-Z0-9_.]+\s*=\s*[^)]+\)/gi, "")
    .replace(/\b[a-zA-Z0-9_.]+\s*=\s*\d+([.,]\d+)?\b/gi, "")
    .replace(/\s*\([a-zA-Z0-9_.]+\s*=\s*[a-zA-Z0-9_-]+\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

/**
 * Renderizador de Markdown Executivo para a Axon IA
 * Trata estritamente parágrafos, listas, tabelas, negritos, códigos e métricas financeiras.
 */
export function AxonMarkdown({ content, className = "" }: AxonMarkdownProps) {
  const elements = useMemo(() => {
    if (!content) return null;

    const sanitized = cleanExecutiveText(content);
    const lines = sanitized.split("\n");
    const blocks: React.ReactNode[] = [];
    let currentList: { type: "ul" | "ol"; items: string[] } | null = null;
    let tableRows: string[][] = [];
    let inTable = false;

    function flushList() {
      if (currentList) {
        if (currentList.type === "ul") {
          blocks.push(
            <ul key={`ul_${blocks.length}`} className="my-2 ml-4 list-disc space-y-1 text-zinc-300">
              {currentList.items.map((item, idx) => (
                <li key={idx}>{renderInline(item)}</li>
              ))}
            </ul>,
          );
        } else {
          blocks.push(
            <ol key={`ol_${blocks.length}`} className="my-2 ml-4 list-decimal space-y-1 text-zinc-300">
              {currentList.items.map((item, idx) => (
                <li key={idx}>{renderInline(item)}</li>
              ))}
            </ol>,
          );
        }
        currentList = null;
      }
    }

    function flushTable() {
      if (inTable && tableRows.length > 0) {
        const headers = tableRows[0];
        const dataRows = tableRows.slice(1).filter((r) => !r.every((c) => c.includes("---")));

        blocks.push(
          <div key={`table_${blocks.length}`} className="my-3 overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full text-left text-xs text-zinc-300">
              <thead className="border-b border-white/10 bg-white/5 font-mono text-[11px] uppercase text-zinc-400">
                <tr>
                  {headers.map((h, i) => (
                    <th key={i} className="px-3 py-2 font-semibold">
                      {renderInline(h.trim())}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono text-xs">
                {dataRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-white/[0.02]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2">
                        {renderInline(cell.trim())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        tableRows = [];
        inTable = false;
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Checa tabela Markdown (| a | b | c |)
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        flushList();
        inTable = true;
        const cols = trimmed
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());
        tableRows.push(cols);
        continue;
      } else if (inTable) {
        flushTable();
      }

      // Linha vazia
      if (!trimmed) {
        flushList();
        continue;
      }

      // Lista com Bullet (- ou *)
      const bulletMatch = trimmed.match(/^[-*]\s+(.*)/);
      if (bulletMatch) {
        if (!currentList || currentList.type !== "ul") {
          flushList();
          currentList = { type: "ul", items: [] };
        }
        currentList.items.push(bulletMatch[1]);
        continue;
      }

      // Lista Numerada (1., 2., etc.)
      const numMatch = trimmed.match(/^\d+\.\s+(.*)/);
      if (numMatch) {
        if (!currentList || currentList.type !== "ol") {
          flushList();
          currentList = { type: "ol", items: [] };
        }
        currentList.items.push(numMatch[1]);
        continue;
      }

      flushList();

      // Headers (### ou ## ou #)
      if (trimmed.startsWith("### ")) {
        blocks.push(
          <h4 key={`h4_${blocks.length}`} className="mt-3 mb-1.5 font-mono text-xs font-bold uppercase tracking-wider text-army-400">
            {renderInline(trimmed.slice(4))}
          </h4>,
        );
        continue;
      }
      if (trimmed.startsWith("## ")) {
        blocks.push(
          <h3 key={`h3_${blocks.length}`} className="mt-4 mb-2 text-sm font-bold text-white">
            {renderInline(trimmed.slice(3))}
          </h3>,
        );
        continue;
      }
      if (trimmed.startsWith("# ")) {
        blocks.push(
          <h2 key={`h2_${blocks.length}`} className="mt-4 mb-2 text-base font-extrabold text-white">
            {renderInline(trimmed.slice(2))}
          </h2>,
        );
        continue;
      }

      // Parágrafo regular
      blocks.push(
        <p key={`p_${blocks.length}`} className="my-1 text-[13px] leading-relaxed text-zinc-200">
          {renderInline(trimmed)}
        </p>,
      );
    }

    flushList();
    flushTable();

    return blocks;
  }, [content]);

  return <div className={`axon-markdown-body leading-relaxed ${className}`}>{elements}</div>;
}

/**
 * Trata inline elements: **bold**, `code`, e badges financeiras
 */
function renderInline(text: string): React.ReactNode {
  // Quebra por código inline `...`
  const codeParts = text.split(/(`[^`]+`)/g);

  return codeParts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded border border-army-500/30 bg-ink-950 px-1.5 py-0.5 font-mono text-[11px] font-medium text-army-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // Quebra por negrito **...**
    const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={idx}>
        {boldParts.map((bPart, bIdx) => {
          if (bPart.startsWith("**") && bPart.endsWith("**")) {
            const inner = bPart.slice(2, -2);
            // Destaca valores em R$ ou percentuais
            const isMetric = /R\$\s*[\d.,]+|[\d.,]+%/.test(inner);
            return (
              <strong
                key={bIdx}
                className={
                  isMetric
                    ? "font-mono font-bold text-army-400"
                    : "font-semibold text-amber-400"
                }
              >
                {inner}
              </strong>
            );
          }
          return bPart;
        })}
      </React.Fragment>
    );
  });
}
