import { Fountain } from 'fountain-js';

export const convertFountainToTiptap = (fountainText: string) => {
  const fountain = new Fountain();
  const parsed = fountain.parse(fountainText, true); // Pass true to get tokens

  const tiptapContent: any[] = [];

  if (parsed.tokens) {
    parsed.tokens.forEach((token: any) => {
      console.log('Fountain Token:', token); // Add this line for debugging
      switch (token.type) {
        case 'scene_heading':
          tiptapContent.push({
            type: 'sceneHeading', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'action':
          tiptapContent.push({
            type: 'action', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'character':
          tiptapContent.push({
            type: 'character', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'parenthetical':
          tiptapContent.push({
            type: 'parenthetical', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'dialogue':
          tiptapContent.push({
            type: 'dialogue', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'transition':
          tiptapContent.push({
            type: 'transition', // Custom TipTap node type
            content: [{ type: 'text', text: token.text }],
          });
          break;
        case 'paragraph': // Default for unclassified text
          tiptapContent.push({
            type: 'paragraph',
            content: [{ type: 'text', text: token.text }],
          });
          break;
        // Add more cases for other Fountain elements as needed
        default:
          // For any unhandled token types, just add them as paragraphs
          if (token.text && token.text.trim().length > 0) {
            tiptapContent.push({
              type: 'paragraph',
              content: [{ type: 'text', text: token.text }],
            });
          }
          break;
      }
    });
  }


  return {
    type: 'doc',
    content: tiptapContent,
  };
};

export const convertTiptapToFountain = (tiptapJson: any) => {
  let fountainText = '';

  tiptapJson.content.forEach((node: any) => {
    // Ensure node.content exists and has at least one element before accessing node.content[0].text
    const textContent = node.content && node.content[0] && node.content[0].text ? node.content[0].text : '';

    switch (node.type) {
      case 'sceneHeading':
        fountainText += `\n${textContent}\n\n`;
        break;
      case 'action':
        fountainText += `${textContent}\n\n`;
        break;
      case 'character':
        fountainText += `${textContent}\n`;
        break;
      case 'parenthetical':
        fountainText += `(${textContent})\n`;
        break;
      case 'dialogue':
        fountainText += `${textContent}\n\n`;
        break;
      case 'transition':
        fountainText += `\n${textContent}\n\n`;
        break;
      case 'paragraph':
        fountainText += `${textContent}\n\n`;
        break;
      default:
        // Handle other node types or ignore
        break;
    }
  });

  return fountainText.trim();
};
