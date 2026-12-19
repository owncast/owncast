import { ReactNode } from 'react';

// Placeholder that survives Mustache rendering in t(): it is not one of the
// characters Mustache escapes, and can't appear in translation text.
const MARKER = '\u0000';

/**
 * Renders a translated sentence with a React node (usually a user's name)
 * placed wherever the translation puts {{variable}}, so translators can move
 * it to fit their language's word order.
 *
 * The node is rendered by React, never as HTML: user-chosen display names
 * can't inject markup, and aren't shown HTML-escaped either.
 */
export function translateWithNode(
  t: (key: string, view?: Record<string, unknown>) => string,
  key: string,
  variable: string,
  node: ReactNode,
): ReactNode {
  const [before, ...rest] = t(key, { [variable]: MARKER }).split(MARKER);
  // A translation that dropped the variable still shows the node, after the text.
  if (rest.length === 0) {
    return (
      <>
        {before} {node}
      </>
    );
  }
  return (
    <>
      {before}
      {node}
      {rest.join('')}
    </>
  );
}
