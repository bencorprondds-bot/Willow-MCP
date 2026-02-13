/**
 * Memory Tools
 *
 * Persistent memory backed by Supabase for cross-session continuity
 */

import { MemoryService } from '../src/services/memoryService.js';

// Tool definitions
export const memoryTools = [
  {
    name: 'memory_start_session',
    description:
      'Start a new creative session. Returns context from previous sessions, active projects, and your creative preferences. Call this at the beginning of each conversation.',
    inputSchema: {
      type: 'object',
      properties: {
        project_name: {
          type: 'string',
          description: 'Optional: specific project to focus on',
        },
      },
    },
  },
  {
    name: 'memory_end_session',
    description:
      'End the current session and save a summary. Call this before ending the conversation to preserve context for next time.',
    inputSchema: {
      type: 'object',
      properties: {
        summary: {
          type: 'string',
          description: 'Brief summary of what was accomplished this session',
        },
        decisions_made: {
          type: 'array',
          items: { type: 'string' },
          description: 'Key creative decisions made during this session',
        },
        open_questions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Unresolved questions to address next time',
        },
      },
      required: ['summary'],
    },
  },
  {
    name: 'memory_get_project',
    description: 'Get details about a specific creative project.',
    inputSchema: {
      type: 'object',
      properties: {
        project_name: {
          type: 'string',
          description: 'Name of the project',
        },
      },
      required: ['project_name'],
    },
  },
  {
    name: 'memory_update_project',
    description: 'Update project status, word count, or other metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        project_name: {
          type: 'string',
          description: 'Name of the project',
        },
        status: {
          type: 'string',
          enum: ['idea', 'outline', 'draft', 'revision', 'review', 'published'],
          description: 'Current project status',
        },
        word_count: {
          type: 'number',
          description: 'Current word count',
        },
        current_draft_id: {
          type: 'string',
          description: 'Google Drive file ID of current draft',
        },
        notes: {
          type: 'string',
          description: 'Additional notes about current state',
        },
      },
      required: ['project_name'],
    },
  },
  {
    name: 'memory_create_project',
    description: 'Create a new creative project to track.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Project name',
        },
        description: {
          type: 'string',
          description: 'Brief project description',
        },
        type: {
          type: 'string',
          enum: ['short_story', 'novel', 'article', 'script', 'other'],
          description: 'Type of creative work',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'memory_list_projects',
    description: 'List all creative projects.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['idea', 'outline', 'draft', 'revision', 'review', 'published', 'all'],
          description: 'Filter by status (default: all active)',
        },
      },
    },
  },
  {
    name: 'memory_record_lesson',
    description:
      'Record a creative lesson learned - what worked or did not work.',
    inputSchema: {
      type: 'object',
      properties: {
        lesson: {
          type: 'string',
          description: 'The insight or lesson learned',
        },
        category: {
          type: 'string',
          enum: ['voice', 'structure', 'pacing', 'character', 'dialogue', 'technique', 'process'],
          description: 'Category of the lesson',
        },
        worked: {
          type: 'boolean',
          description: 'Did this approach work well?',
        },
        project_name: {
          type: 'string',
          description: 'Optional: associated project',
        },
      },
      required: ['lesson', 'category', 'worked'],
    },
  },
  {
    name: 'memory_get_lessons',
    description: 'Retrieve creative lessons and preferences.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['voice', 'structure', 'pacing', 'character', 'dialogue', 'technique', 'process', 'all'],
          description: 'Filter by category (default: all)',
        },
        worked_only: {
          type: 'boolean',
          description: 'Only return things that worked',
        },
      },
    },
  },
  {
    name: 'memory_record_feedback',
    description: 'Record feedback received on a piece of writing.',
    inputSchema: {
      type: 'object',
      properties: {
        project_name: {
          type: 'string',
          description: 'Project the feedback is for',
        },
        source: {
          type: 'string',
          description: 'Source of feedback (e.g., "critic_persona", "haiku_chorus", "self")',
        },
        feedback: {
          type: 'string',
          description: 'The feedback content',
        },
        acted_on: {
          type: 'boolean',
          description: 'Was this feedback incorporated?',
        },
      },
      required: ['project_name', 'source', 'feedback'],
    },
  },
  {
    name: 'memory_search',
    description:
      'Search across all memory (projects, lessons, feedback, sessions) for relevant context.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'What to search for',
        },
      },
      required: ['query'],
    },
  },
];

// Tool handlers
export async function handleMemoryTool(name, args) {
  const service = MemoryService.initialize();

  switch (name) {
    case 'memory_start_session': {
      const data = await service.startSession(args.project_name);

      let response = '# Session Started\n\n';

      if (data.recentSessions.length > 0) {
        response += '## Recent Sessions\n';
        for (const s of data.recentSessions) {
          response += `- ${s.ended_at?.slice(0, 10) || 'In progress'}: ${s.summary || 'No summary'}\n`;
          if (s.open_questions?.length > 0) {
            response += `  Open questions: ${s.open_questions.join(', ')}\n`;
          }
        }
        response += '\n';
      }

      if (data.focusProject) {
        response += `## Current Project: ${data.focusProject.name}\n`;
        response += `- Status: ${data.focusProject.status}\n`;
        response += `- Word count: ${data.focusProject.word_count || 'N/A'}\n`;
        if (data.focusProject.notes) {
          response += `- Notes: ${data.focusProject.notes}\n`;
        }
        response += '\n';
      } else if (data.activeProjects.length > 0) {
        response += '## Active Projects\n';
        for (const p of data.activeProjects) {
          response += `- ${p.name} (${p.status}) - ${p.word_count || 0} words\n`;
        }
        response += '\n';
      }

      if (data.lessons.length > 0) {
        response += '## Creative Preferences\n';
        for (const l of data.lessons) {
          response += `- [${l.category}] ${l.content}\n`;
        }
      }

      return {
        content: [{ type: 'text', text: response }],
        _meta: { session_id: data.session.id },
      };
    }

    case 'memory_end_session': {
      await service.endSession(
        args.summary,
        args.decisions_made,
        args.open_questions
      );

      return {
        content: [
          {
            type: 'text',
            text: `Session ended. Summary saved:\n"${args.summary}"\n\nSee you next time!`,
          },
        ],
      };
    }

    case 'memory_get_project': {
      const result = await service.getProject(args.project_name);
      if (!result) {
        return {
          content: [
            { type: 'text', text: `Project "${args.project_name}" not found.` },
          ],
        };
      }

      const { project, feedback } = result;

      let response = `# ${project.name}\n\n`;
      response += `- Status: ${project.status}\n`;
      response += `- Type: ${project.type || 'Not specified'}\n`;
      response += `- Word count: ${project.word_count || 0}\n`;
      response += `- Created: ${project.created_at?.slice(0, 10)}\n`;
      response += `- Last updated: ${project.updated_at?.slice(0, 10)}\n`;

      if (project.description) {
        response += `\n## Description\n${project.description}\n`;
      }

      if (project.notes) {
        response += `\n## Notes\n${project.notes}\n`;
      }

      if (project.key_decisions?.length > 0) {
        response += `\n## Key Decisions\n`;
        for (const d of project.key_decisions) {
          response += `- ${d}\n`;
        }
      }

      if (feedback?.length > 0) {
        response += `\n## Recent Feedback\n`;
        for (const f of feedback) {
          response += `- [${f.source}] ${f.feedback.slice(0, 100)}${f.feedback.length > 100 ? '...' : ''}\n`;
        }
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'memory_update_project': {
      const updated = await service.updateProject(args.project_name, {
        status: args.status,
        word_count: args.word_count,
        current_draft_id: args.current_draft_id,
        notes: args.notes,
      });

      if (!updated) {
        return {
          content: [
            { type: 'text', text: `Project "${args.project_name}" not found.` },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `Updated "${updated.name}"`,
          },
        ],
      };
    }

    case 'memory_create_project': {
      const project = await service.createProject(
        args.name,
        args.description,
        args.type
      );

      return {
        content: [
          {
            type: 'text',
            text: `Created project "${project.name}" (${project.type})`,
          },
        ],
      };
    }

    case 'memory_list_projects': {
      const projects = await service.listProjects(args.status);

      if (!projects.length) {
        return {
          content: [{ type: 'text', text: 'No projects found.' }],
        };
      }

      let response = '# Projects\n\n';
      for (const p of projects) {
        response += `## ${p.name}\n`;
        response += `- Status: ${p.status}\n`;
        response += `- Words: ${p.word_count || 0}\n`;
        response += `- Updated: ${p.updated_at?.slice(0, 10)}\n\n`;
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'memory_record_lesson': {
      await service.recordLesson(
        args.lesson,
        args.category,
        args.worked,
        args.project_name
      );

      return {
        content: [
          {
            type: 'text',
            text: `Recorded lesson [${args.category}]: "${args.lesson}" (${args.worked ? 'worked' : 'did not work'})`,
          },
        ],
      };
    }

    case 'memory_get_lessons': {
      const lessons = await service.getLessons(args.category, args.worked_only);

      if (!lessons.length) {
        return {
          content: [{ type: 'text', text: 'No lessons recorded yet.' }],
        };
      }

      let response = '# Creative Lessons\n\n';

      // Group by category
      const byCategory = {};
      for (const l of lessons) {
        if (!byCategory[l.category]) byCategory[l.category] = [];
        byCategory[l.category].push(l);
      }

      for (const [cat, items] of Object.entries(byCategory)) {
        response += `## ${cat.charAt(0).toUpperCase() + cat.slice(1)}\n`;
        for (const l of items) {
          const icon = l.worked ? '✓' : '✗';
          response += `- ${icon} ${l.content}\n`;
        }
        response += '\n';
      }

      return { content: [{ type: 'text', text: response }] };
    }

    case 'memory_record_feedback': {
      await service.recordFeedback(
        args.project_name,
        args.source,
        args.feedback,
        args.acted_on
      );

      return {
        content: [
          {
            type: 'text',
            text: `Recorded feedback from ${args.source} on "${args.project_name}"`,
          },
        ],
      };
    }

    case 'memory_search': {
      const results = await service.searchMemory(args.query);
      const { projects, lessons, sessions } = results;

      if (!projects.length && !lessons.length && !sessions.length) {
        return {
          content: [
            { type: 'text', text: `No results found for "${args.query}"` },
          ],
        };
      }

      let response = `# Search Results for "${args.query}"\n\n`;

      for (const p of projects) {
        response += `- [Project] ${p.name}: ${(p.description || p.notes || '').slice(0, 100)}...\n`;
      }
      for (const l of lessons) {
        response += `- [Lesson] ${l.category}: ${l.content.slice(0, 100)}...\n`;
      }
      for (const s of sessions) {
        response += `- [Session] ${s.ended_at?.slice(0, 10)}: ${(s.summary || '').slice(0, 100)}...\n`;
      }

      return { content: [{ type: 'text', text: response }] };
    }

    default:
      throw new Error(`Unknown memory tool: ${name}`);
  }
}
