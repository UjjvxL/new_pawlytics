import { Fragment, type CSSProperties } from "react";

/** Wraps each word so headings can rise into view word by word. Reads as plain text. */
export default function SplitWords({ text, delay = 0 }: { text: string; delay?: number }) {
  const words = text.split(" ");
  return (
    <span className="lp-split" style={{ "--d": `${delay}ms` } as CSSProperties}>
      {words.map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          <span className="lp-split__w" style={{ "--i": index } as CSSProperties}>
            <span>{word}</span>
          </span>
          {index < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </span>
  );
}
