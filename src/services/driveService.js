import { getGoogleClients } from '../utils/googleClient.js';

// Default folder IDs for backward compatibility until dynamic resolution is fully implemented
const DEFAULT_FOLDERS = {
  inbox: process.env.DRIVE_FOLDER_INBOX,
  in_development: process.env.DRIVE_FOLDER_IN_DEVELOPMENT,
  ready_for_review: process.env.DRIVE_FOLDER_READY_FOR_REVIEW,
  published: process.env.DRIVE_FOLDER_PUBLISHED,
  characters: process.env.DRIVE_FOLDER_CHARACTERS,
  reference_docs: process.env.DRIVE_FOLDER_REFERENCE_DOCS,
  world: process.env.DRIVE_FOLDER_WORLD,
};

export class DriveService {
  constructor(driveClient, docsClient, rootFolderId = null) {
    this.drive = driveClient;
    this.docs = docsClient;
    this.rootFolderId = rootFolderId;
    this.folderCache = new Map();
  }

  static instance = null;

  static async initialize() {
    if (DriveService.instance) return DriveService.instance;

    const { drive, docs } = await getGoogleClients();
    const rootFolderId = process.env.DRIVE_ROOT_FOLDER_ID;
    DriveService.instance = new DriveService(drive, docs, rootFolderId);
    return DriveService.instance;
  }

  async getFolderId(name) {
    // Check cache first
    if (this.folderCache.has(name)) {
      return this.folderCache.get(name);
    }

    // Check environment variables (backward compatibility)
    if (DEFAULT_FOLDERS[name]) {
      this.folderCache.set(name, DEFAULT_FOLDERS[name]);
      return DEFAULT_FOLDERS[name];
    }

    // Dynamic resolution if root folder is configured
    if (this.rootFolderId) {
      // Search for folder in root
      const query = `mimeType = 'application/vnd.google-apps.folder' and name = '${name}' and '${this.rootFolderId}' in parents and trashed = false`;
      const response = await this.drive.files.list({
        q: query,
        fields: 'files(id, name)',
        pageSize: 1,
      });

      if (response.data.files && response.data.files.length > 0) {
        const id = response.data.files[0].id;
        this.folderCache.set(name, id);
        return id;
      }

      // If not found, create it?
      // For now, let's create it to be helpful
      try {
        const folder = await this.drive.files.create({
          requestBody: {
            name: name,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [this.rootFolderId],
          },
          fields: 'id',
        });

        const id = folder.data.id;
        this.folderCache.set(name, id);
        return id;
      } catch (error) {
        console.error(`Failed to create folder '${name}':`, error);
        // Fall through to error
      }
    }

    throw new Error(`Unknown folder: ${name}. Please configure DRIVE_ROOT_FOLDER_ID or specific folder env vars.`);
  }

  async listFiles(folderName, limit = 20) {
    const folderId = await this.getFolderId(folderName);

    const response = await this.drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      pageSize: limit,
      fields: 'files(id, name, mimeType, modifiedTime, size)',
      orderBy: 'modifiedTime desc',
    });

    return response.data.files || [];
  }

  async readFile(fileId) {
    const meta = await this.drive.files.get({
      fileId,
      fields: 'name, mimeType',
    });

    let content;
    if (meta.data.mimeType === 'application/vnd.google-apps.document') {
      const doc = await this.docs.documents.get({ documentId: fileId });
      content = this.extractTextFromDoc(doc.data);
    } else {
      const response = await this.drive.files.get(
        { fileId, alt: 'media' },
        { responseType: 'text' }
      );
      content = response.data;
    }

    return {
      name: meta.data.name,
      content,
      mimeType: meta.data.mimeType,
    };
  }

  async writeFile(title, content, folderName = 'in_development', fileId = null) {
    // If folderName is not provided but we have a fileId, we might not need to move it.
    // But the current logic defaults folderName to 'in_development'.
    // If updating, we should probably check if it's already in a folder, or just update content.
    // The original logic updated title/content if fileId provided, but didn't move it unless move tool used.
    // Wait, original `drive_write_file` logic:
    /*
      if (args.file_id) {
         // update content
         // update title
      } else {
         // create doc
         // add content
         // move to folder
      }
    */
    // It didn't move existing files. So `folderName` is ignored for updates?
    // Let's stick to that behavior.

    if (fileId) {
      // Update existing
      await this.docs.documents.batchUpdate({
        documentId: fileId,
        requestBody: {
          requests: [
            {
              deleteContentRange: {
                range: {
                  startIndex: 1,
                  endIndex: 2147483647,
                },
              },
            },
            {
              insertText: {
                location: { index: 1 },
                text: content,
              },
            },
          ],
        },
      });

      // Update title
      if (title) {
        await this.drive.files.update({
          fileId,
          requestBody: { name: title },
        });
      }

      return { id: fileId, title, action: 'updated' };
    } else {
      // Create new
      const folderId = await this.getFolderId(folderName);

      const doc = await this.docs.documents.create({
        requestBody: { title },
      });
      const docId = doc.data.documentId;

      if (content) {
        await this.docs.documents.batchUpdate({
          documentId: docId,
          requestBody: {
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: content,
                },
              },
            ],
          },
        });
      }

      // Move to folder
      // When created, it's in root (or My Drive). We add parent.
      await this.drive.files.update({
        fileId: docId,
        addParents: folderId,
        fields: 'id, parents',
      });

      return { id: docId, title, folderId, action: 'created' };
    }
  }

  async searchFiles(query, limit = 10) {
    // Should we scope search to root folder?
    // "Search files by name or content across all folders."
    // If we have a root, maybe scope to it?
    // `q: '${rootId}' in parents` only searches direct children.
    // To search recursively, we rely on `fullText contains`.
    // We can't easily scope to a tree without walking it.
    // So global search is fine, or maybe `trashed = false` is enough.

    const response = await this.drive.files.list({
      q: `fullText contains '${query}' and trashed = false`,
      pageSize: limit,
      fields: 'files(id, name, mimeType, modifiedTime, parents)',
      orderBy: 'modifiedTime desc',
    });
    return response.data.files || [];
  }

  async moveFile(fileId, targetFolderName) {
    const targetFolderId = await this.getFolderId(targetFolderName);

    const file = await this.drive.files.get({
      fileId,
      fields: 'parents, name',
    });

    const previousParents = file.data.parents ? file.data.parents.join(',') : '';

    await this.drive.files.update({
      fileId,
      addParents: targetFolderId,
      removeParents: previousParents,
      fields: 'id, parents',
    });

    return { id: fileId, name: file.data.name, targetFolder: targetFolderName };
  }

  extractTextFromDoc(doc) {
    let text = '';
    const content = doc.body?.content || [];

    for (const element of content) {
      if (element.paragraph) {
        for (const el of element.paragraph.elements || []) {
          if (el.textRun) {
            text += el.textRun.content;
          }
        }
      }
    }
    return text;
  }
}
