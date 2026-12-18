import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Normalizes alternate LaTeX delimiters (\(...\), \[...\]) and wraps
 * stray naked LaTeX commands so every math & science symbol renders crisply via KaTeX.
 */
function normalizeMathInput(raw: string): string {
  if (!raw) return '';
  let s = raw
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner) => `$${inner}$`);

  // Convert common literal escapes into clean display symbols inside plain prose
  // only when outside $...$ math mode.
  const parts = s.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  const fixed = parts.map((chunk, idx) => {
    if (idx % 2 === 1) return chunk; // already math mode
    // If chunk contains an unwrapped LaTeX command, wrap just that math expression
    let c = chunk
      .replace(/\\text\{([^}]+)\}/g, '$1')
      .replace(/\\AA\b/g, 'Å')
      .replace(/\\circ\b/g, '°')
      .replace(/\\Omega\b/g, 'Ω')
      .replace(/\\mu\b/g, 'μ')
      .replace(/\\lambda\b/g, 'λ')
      .replace(/\\theta\b/g, 'θ')
      .replace(/\\alpha\b/g, 'α')
      .replace(/\\beta\b/g, 'β')
      .replace(/\\gamma\b/g, 'γ')
      .replace(/\\delta\b/g, 'δ')
      .replace(/\\Delta\b/g, 'Δ')
      .replace(/\\eta\b/g, 'η')
      .replace(/\\pi\b/g, 'π')
      .replace(/\\times\b/g, '×')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\approx\b/g, '≈')
      .replace(/\\implies\b/g, '⇒')
      .replace(/\\to\b/g, '→')
      .replace(/\\propto\b/g, '∝')
      .replace(/\\pm\b/g, '±')
      .replace(/\\leq\b/g, '≤')
      .replace(/\\geq\b/g, '≥');
    // Wrap standalone \frac{...}{...}, \dfrac{...}{...}, or \sqrt{...} if left bare
    c = c.replace(
      /(\\(?:d?frac|sqrt|binom)\{[^{}]*\}(?:\{[^{}]*\})?)/g,
      (_m, expr) => `$${expr}$`
    );
    return c;
  });

  return fixed.join('');
}

/**
 * Safely renders prose mixed with inline ($...$) and block ($$...$$) LaTeX math
 * with proper KaTeX HTML baseline alignment so symbols never jump or break.
 */
export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  const normalized = normalizeMathInput(text);
  const tokens: Array<{ type: 'text' | 'block' | 'inline'; value: string }> = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: normalized.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      tokens.push({ type: 'block', value: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'inline', value: match[2] });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < normalized.length) {
    tokens.push({ type: 'text', value: normalized.slice(lastIndex) });
  }

  return (
    <span className={`whitespace-pre-line break-words leading-relaxed ${className}`}>
      {tokens.map((tok, idx) => {
        if (tok.type === 'text') {
          return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
        }
        try {
          const cleanTex = tok.value.trim();
          const html = katex.renderToString(cleanTex, {
            displayMode: tok.type === 'block',
            throwOnError: false,
            strict: false,
            output: 'html',
          });
          return tok.type === 'block' ? (
            <span
              key={idx}
              className="block my-2 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <span
              key={idx}
              className="inline px-0.5"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <code key={idx}>{tok.value}</code>;
        }
      })}
    </span>
  );
};
