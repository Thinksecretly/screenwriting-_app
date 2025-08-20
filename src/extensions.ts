import { Node, Extension } from '@tiptap/core';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { Document } from '@tiptap/extension-document';
import { InputRule } from '@tiptap/core';
import { NodeType } from '@tiptap/pm/model';
import type { KeyboardShortcutCommand } from '@tiptap/core';

const SceneHeading = Node.create({
  name: 'sceneHeading',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [
      {
        tag: 'p',
        getAttrs: node => {
          const textContent = node.textContent || '';
          return textContent.startsWith('INT.') || textContent.startsWith('EXT.') ? { 'data-type': 'scene-heading' } : false;
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'scene-heading' }, 0];
  },
});

const Action = Node.create({
  name: 'action',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [{ tag: 'p', getAttrs: node => node.getAttribute('data-type') === 'action' ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'action' }, 0];
  },
});

const Character = Node.create({
  name: 'character',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [{ tag: 'p', getAttrs: node => node.getAttribute('data-type') === 'character' ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'character' }, 0];
  },
});

const Parenthetical = Node.create({
  name: 'parenthetical',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [{ tag: 'p', getAttrs: node => node.getAttribute('data-type') === 'parenthetical' ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'parenthetical' }, 0];
  },
});

const Dialogue = Node.create({
  name: 'dialogue',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [{ tag: 'p', getAttrs: node => node.getAttribute('data-type') === 'dialogue' ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'dialogue' }, 0];
  },
});

const Transition = Node.create({
  name: 'transition',
  group: 'block',
  content: 'text*',
  parseHTML() {
    return [{ tag: 'p', getAttrs: node => node.getAttribute('data-type') === 'transition' ? {} : false }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['p', { ...HTMLAttributes, 'data-type': 'transition' }, 0];
  },
});

const ScreenplayInputRules = Extension.create({
  name: 'screenplayInputRules',


  addInputRules() {
    return [
      new InputRule({
        find: /^(INT\.|EXT\.)\s/,
        handler: ({ state, range, match }) => {
          const { tr } = state;
          const start = range.from;
          const end = range.to;

          tr.deleteRange(start, end);
          tr.setBlockType(start, start, this.editor.schema.nodes.sceneHeading);
        },
      }),
      new InputRule({
        find: /^([A-Z\s]{2,})\n/, // Matches 2 or more uppercase letters/spaces followed by a newline
        handler: ({ state, range, match }) => {
          const { tr } = state;
          const start = range.from;
          const end = range.to;

          tr.deleteRange(start, end);
          tr.setBlockType(start, start, this.editor.schema.nodes.character);
        },
      }),
      new InputRule({
        find: /^\((.*)\)$/, // Matches text enclosed in parentheses
        handler: ({ state, range, match }) => {
          const { tr } = state;
          const start = range.from;
          const end = range.to;

          tr.deleteRange(start, end);
          tr.setBlockType(start, start, this.editor.schema.nodes.parenthetical);
        },
      }),
      new InputRule({
        find: /^(FADE OUT\.|CUT TO:|DISSOLVE TO:)\s*$/, // Matches common transitions
        handler: ({ state, range, match }) => {
          const { tr } = state;
          const start = range.from;
          const end = range.to;

          tr.deleteRange(start, end);
          tr.setBlockType(start, start, this.editor.schema.nodes.transition);
        },
      }),
    ];
  },

  addKeyboardShortcuts() {
    return {
      'Tab': ({ editor }) => {
        const { selection } = editor.state;
        const { $from } = selection;
        const currentBlockType = $from.parent.type.name;

        console.log('Tab pressed!');
        console.log('Current Block Type:', currentBlockType);

        const screenplayTypes = [
          'paragraph', // Default for action
          'sceneHeading',
          'character',
          'parenthetical',
          'dialogue',
          'transition',
        ];

        const currentIndex = screenplayTypes.indexOf(currentBlockType);
        const nextIndex = (currentIndex + 1) % screenplayTypes.length;
        const nextBlockType = screenplayTypes[nextIndex];

        console.log('Next Block Type:', nextBlockType);

        return editor.chain().focus().setNode(nextBlockType).run();
      },
    };
  },
});

export const ScreenplayExtensions = [
  Document,
  Paragraph,
  Text,
  SceneHeading,
  Action,
  Character,
  Parenthetical,
  Dialogue,
  Transition,
  ScreenplayInputRules,
];
