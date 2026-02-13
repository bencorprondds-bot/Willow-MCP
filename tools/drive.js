/**
 * Google Drive Tools
 *
 * Provides read/write/list access to Google Drive for Claude Desktop
 */

import { DriveService } from '../src/services/driveService.js';

// Suggested folder names for documentation
const SUGGESTED_FOLDERS = [
  'inbox',
  'in_development',
  'ready_for_review',
  'published',
  'characters',
  'reference_docs',
  'world',
];

const folderDescription = `Folder name (e.g., ${SUGGESTED_FOLDERS.join(', ')}). You can also specify any other folder name, and it will be created if it doesn't exist within the configured root.`;

// Tool definitions
export const driveTools = [
  {
    name: 'drive_list_files',
    description:
      'List files in a Google Drive folder. Use this to see what documents exist.',
    inputSchema: {
      type: 'object',
      properties: {
        folder: {
          type: 'string',
          description: folderDescription,
        },
        limit: {
          type: 'number',
          description: 'Maximum number of files to return (default 20)',
          default: 20,
        },
      },
      required: ['folder'],
    },
  },
  {
    name: 'drive_read_file',
    description:
      'Read the contents of a Google Doc. Returns the full text content.',
    inputSchema: {
      type: 'object',
      properties: {
        file_id: {
          type: 'string',
          description: 'The Google Drive file ID',
        },
      },
      required: ['file_id'],
    },
  },
  {
    name: 'drive_write_file',
    description:
      'Create a new Google Doc or update an existing one.',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Document title',
        },
        content: {
          type: 'string',
          description: 'Document content (plain text or markdown)',
        },
        folder: {
          type: 'string',
          description: `Target folder. ${folderDescription}`,
          default: 'in_development',
        },
        file_id: {
          type: 'string',
          description:
            'Optional: existing file ID to update instead of creating new',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'drive_search',
    description:
      'Search for files by name or content across all folders.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query (searches file names and content)',
        },
        limit: {
          type: 'number',
          description: 'Maximum results (default 10)',
          default: 10,
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'drive_move_file',
    description:
      'Move a file from one folder to another (e.g., from in_development to published).',
    inputSchema: {
      type: 'object',
      properties: {
        file_id: {
          type: 'string',
          description: 'The file ID to move',
        },
        to_folder: {
          type: 'string',
          description: `Destination folder. ${folderDescription}`,
        },
      },
      required: ['file_id', 'to_folder'],
    },
  },
];

// Tool handlers
export async function handleDriveTool(name, args) {
  const service = await DriveService.initialize();

  switch (name) {
    case 'drive_list_files': {
      const files = await service.listFiles(args.folder, args.limit);
      const fileList = files
        .map(
          (f) =>
            `- ${f.name} (ID: ${f.id}, Modified: ${f.modifiedTime})`
        )
        .join('\n');

      return {
        content: [
          {
            type: 'text',
            text:
              files.length > 0
                ? `Files in ${args.folder}:\n${fileList}`
                : `No files found in ${args.folder}`,
          },
        ],
      };
    }

    case 'drive_read_file': {
      const { name: fileName, content } = await service.readFile(args.file_id);
      return {
        content: [
          {
            type: 'text',
            text: `# ${fileName}\n\n${content}`,
          },
        ],
      };
    }

    case 'drive_write_file': {
      const result = await service.writeFile(
        args.title,
        args.content,
        args.folder,
        args.file_id
      );

      return {
        content: [
          {
            type: 'text',
            text: result.action === 'updated'
              ? `Updated document "${result.title}" (ID: ${result.id})`
              : `Created document "${result.title}" in ${args.folder || 'in_development'} (ID: ${result.id})`,
          },
        ],
      };
    }

    case 'drive_search': {
      const files = await service.searchFiles(args.query, args.limit);
      const fileList = files
        .map((f) => `- ${f.name} (ID: ${f.id})`)
        .join('\n');

      return {
        content: [
          {
            type: 'text',
            text:
              files.length > 0
                ? `Search results for "${args.query}":\n${fileList}`
                : `No files found matching "${args.query}"`,
          },
        ],
      };
    }

    case 'drive_move_file': {
      const result = await service.moveFile(args.file_id, args.to_folder);
      return {
        content: [
          {
            type: 'text',
            text: `Moved "${result.name}" to ${args.to_folder}`,
          },
        ],
      };
    }

    default:
      throw new Error(`Unknown drive tool: ${name}`);
  }
}
