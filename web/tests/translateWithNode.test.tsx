import { render } from '@testing-library/react';
import { translateWithNode } from '../utils/translateWithNode';

// Mimics next-export-i18n's t(): looks up the template and fills {{vars}},
// HTML-escaping the values the way its Mustache rendering does.
const escape = (s: string) => s.replace(/[&<>"'`=/]/g, c => `&#${c.charCodeAt(0)};`);
const makeT =
  (translations: Record<string, string>) =>
  (key: string, view: Record<string, unknown> = {}) =>
    (translations[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, v) => escape(String(view[v] ?? '')));

const renderText = (node: React.ReactNode) => render(<p>{node}</p>).container.querySelector('p');

describe('translateWithNode', () => {
  it('places the node where the translation puts the variable', () => {
    const t = makeT({ ban: 'Bannir {{name}} et supprimer ses messages ?' });
    const p = renderText(translateWithNode(t, 'ban', 'name', <strong>Alice</strong>));
    expect(p.innerHTML).toBe('Bannir <strong>Alice</strong> et supprimer ses messages ?');
  });

  it('renders a hostile display name as text, not markup', () => {
    const t = makeT({ ban: 'Ban {{name}}?' });
    const p = renderText(
      translateWithNode(t, 'ban', 'name', <strong>{'<img src=x onerror=alert(1)>'}</strong>),
    );
    expect(p.querySelector('img')).toBeNull();
    expect(p.textContent).toBe('Ban <img src=x onerror=alert(1)>?');
  });

  it('does not show names HTML-escaped', () => {
    const t = makeT({ ban: 'Ban {{name}}?' });
    const p = renderText(translateWithNode(t, 'ban', 'name', "Tom & Jerry's"));
    expect(p.textContent).toBe("Ban Tom & Jerry's?");
  });

  it('still shows the node when a translation dropped the variable', () => {
    const t = makeT({ ban: 'Ban this user?' });
    const p = renderText(translateWithNode(t, 'ban', 'name', 'Alice'));
    expect(p.textContent).toBe('Ban this user? Alice');
  });

  it('places the node at every occurrence of a repeated variable', () => {
    const t = makeT({ del: 'Supprimer {{name}} ? Les données de {{name}} seront perdues.' });
    const p = renderText(translateWithNode(t, 'del', 'name', <strong>Alice</strong>));
    expect(p.innerHTML).toBe(
      'Supprimer <strong>Alice</strong> ? Les données de <strong>Alice</strong> seront perdues.',
    );
  });

  it('works with the variable at the start of the sentence', () => {
    const t = makeT({ seen: '{{name}} a été banni·e.' });
    const p = renderText(translateWithNode(t, 'seen', 'name', 'Alice'));
    expect(p.textContent).toBe('Alice a été banni·e.');
  });
});
