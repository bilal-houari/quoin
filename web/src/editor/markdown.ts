import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { yamlFrontmatter } from '@codemirror/lang-yaml';
import { tags } from '@lezer/highlight';

export const markdownSource = yamlFrontmatter({ content: markdown({ base: markdownLanguage }) });

export const markdownHighlight = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.heading, class: 'md-heading' },
  { tag: tags.strong, class: 'md-strong' },
  { tag: tags.emphasis, class: 'md-emphasis' },
  { tag: tags.strikethrough, class: 'md-strike' },
  { tag: [tags.link, tags.url], class: 'md-link' },
  { tag: [tags.monospace, tags.string], class: 'md-code' },
  { tag: [tags.quote, tags.meta, tags.processingInstruction], class: 'md-markup' },
]));
