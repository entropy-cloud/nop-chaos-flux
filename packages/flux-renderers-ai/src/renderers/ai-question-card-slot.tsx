import { useEffect, useRef, useState } from 'react';

/**
 * M2-WI4 (design.md §6): `ai-chat.questionCard` activation slot. The region
 * render handle ALWAYS returns a truthy React element (the runtime compiles
 * region content into an element even when the host component renders null),
 * so "renders non-null" must be measured on the DOM, not on the node identity.
 *
 * Activation contract (binding): mount the host node and measure it after the
 * commit (in a passive effect, after the parent `useHostScope` layout effect
 * has projected `requestKey` into the region scope) — any element child or
 * non-whitespace text ⇒ the question card REPLACES the sender (node stays
 * mounted); empty render ⇒ the built-in `AiSenderView` fallback takes over (a
 * host rendering empty must never strip the composer). Keying this slot on
 * `requestKey` in `ai-chat` re-arms it whenever the host switches requests.
 */
export function AiChatQuestionCardSlot(props: { node: React.ReactNode; fallback: React.ReactNode }): React.ReactElement {
  const [active, setActive] = useState(true);
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || !hostRef.current) return;
      const nonEmpty =
        hostRef.current.querySelector('*') != null || (hostRef.current.textContent?.trim() ?? '') !== '';
      setActive((prev) => (prev === nonEmpty ? prev : nonEmpty));
    });
    return () => {
      cancelled = true;
    };
  });

  if (!active) {
    return <>{props.fallback}</>;
  }
  return (
    <div data-slot="ai-chat-question-card" ref={hostRef}>
      {props.node}
    </div>
  );
}
