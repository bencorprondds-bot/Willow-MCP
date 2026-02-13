/**
 * Chorus Tools
 *
 * Multi-perspective feedback using different personas and models
 */

import { ChorusService } from '../src/services/chorusService.js';

// Tool definitions
export const chorusTools = [
  {
    name: 'chorus_get_feedback',
    description:
      'Get feedback from a specific editorial persona. Use this for targeted critique from a particular perspective.',
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'The writing to get feedback on',
        },
        persona: {
          type: 'string',
          description: 'Which persona to get feedback from (key)',
        },
        focus: {
          type: 'string',
          description: 'Optional: specific aspect to focus feedback on',
        },
      },
      required: ['content', 'persona'],
    },
  },
  {
    name: 'chorus_full_review',
    description:
      'Get feedback from multiple personas at once. Returns a comprehensive multi-perspective review. Uses Haiku for cost efficiency.',
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'The writing to review',
        },
        personas: {
          type: 'array',
          items: {
            type: 'string',
          },
          description:
            'Which personas to include (default: harsh_critic, supportive_reader, copy_editor)',
        },
      },
      required: ['content'],
    },
  },
  {
    name: 'chorus_quick_takes',
    description:
      'Get multiple quick reactions using varied temperature settings. Useful for exploring different directions.',
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'The writing or idea to react to',
        },
        question: {
          type: 'string',
          description: 'Specific question to answer about the content',
        },
        num_takes: {
          type: 'number',
          description: 'Number of different takes to generate (default 3, max 5)',
          default: 3,
        },
      },
      required: ['content', 'question'],
    },
  },
  {
    name: 'chorus_consensus',
    description:
      'After getting multiple pieces of feedback, synthesize them into actionable recommendations.',
    inputSchema: {
      type: 'object',
      properties: {
        feedback_items: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of feedback strings to synthesize',
        },
        original_content: {
          type: 'string',
          description: 'The original content that was reviewed',
        },
      },
      required: ['feedback_items'],
    },
  },
  {
    name: 'chorus_list_personas',
    description: 'List all available editorial personas and their focus areas.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'chorus_create_persona',
    description: 'Create a new custom editorial persona.',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          description: 'Unique identifier for the persona (e.g., "sci_fi_expert")',
        },
        name: {
          type: 'string',
          description: 'Display name (e.g., "The Sci-Fi Expert")',
        },
        prompt: {
          type: 'string',
          description: 'System prompt defining the persona\'s perspective and behavior',
        },
        description: {
          type: 'string',
          description: 'Brief description of what this persona focuses on',
        },
      },
      required: ['key', 'name', 'prompt'],
    },
  },
  {
    name: 'chorus_update_persona',
    description: 'Update an existing editorial persona.',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          description: 'The key of the persona to update',
        },
        updates: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            prompt: { type: 'string' },
            description: { type: 'string' },
          },
          description: 'Fields to update',
        },
      },
      required: ['key', 'updates'],
    },
  },
  {
    name: 'chorus_delete_persona',
    description: 'Delete a custom persona.',
    inputSchema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          description: 'The key of the persona to delete',
        },
      },
      required: ['key'],
    },
  },
];

// Tool handlers
export async function handleChorusTool(name, args) {
  const service = ChorusService.initialize();

  switch (name) {
    case 'chorus_get_feedback': {
      const { persona, feedback } = await service.getFeedback(
        args.content,
        args.persona,
        args.focus
      );

      return {
        content: [
          {
            type: 'text',
            text: `## ${persona}\n\n${feedback}`,
          },
        ],
      };
    }

    case 'chorus_full_review': {
      const results = await service.fullReview(args.content, args.personas);

      let response = '# Multi-Perspective Review\n\n';
      for (const r of results) {
        response += `## ${r.persona}\n\n${r.feedback}\n\n---\n\n`;
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'chorus_quick_takes': {
      const takes = await service.quickTakes(
        args.content,
        args.question,
        args.num_takes
      );

      let response = `# Quick Takes: "${args.question}"\n\n`;
      for (const t of takes) {
        response += `**Take ${t.take}** (temp ${t.temperature}):\n${t.response}\n\n`;
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'chorus_consensus': {
      const consensus = await service.consensus(
        args.feedback_items,
        args.original_content
      );

      return {
        content: [
          {
            type: 'text',
            text: `## Consensus Synthesis\n\n${consensus}`,
          },
        ],
      };
    }

    case 'chorus_list_personas': {
      const personas = await service.getPersonas();
      let response = '# Available Editorial Personas\n\n';

      for (const [key, persona] of Object.entries(personas)) {
        response += `## ${persona.name}\n`;
        response += `Key: \`${key}\`\n\n`;
        response += `Description: ${persona.description || 'No description'}\n`;
        response += `Prompt Preview: ${persona.prompt.slice(0, 100)}...\n\n`;
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'chorus_create_persona': {
      const persona = await service.createPersona(
        args.key,
        args.name,
        args.prompt,
        args.description
      );

      return {
        content: [
          {
            type: 'text',
            text: `Created persona "${persona.name}" (key: ${persona.key})`,
          },
        ],
      };
    }

    case 'chorus_update_persona': {
      const persona = await service.updatePersona(args.key, args.updates);

      return {
        content: [
          {
            type: 'text',
            text: `Updated persona "${persona.name}" (key: ${persona.key})`,
          },
        ],
      };
    }

    case 'chorus_delete_persona': {
      await service.deletePersona(args.key);

      return {
        content: [
          {
            type: 'text',
            text: `Deleted persona with key "${args.key}"`,
          },
        ],
      };
    }

    default:
      throw new Error(`Unknown chorus tool: ${name}`);
  }
}
