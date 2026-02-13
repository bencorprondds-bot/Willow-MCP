import { jest } from '@jest/globals';
import { DriveService } from '../src/services/driveService.js';

describe('DriveService', () => {
  let mockDrive;
  let mockDocs;
  let service;
  const rootId = 'test-root-id';

  beforeEach(() => {
    mockDrive = {
      files: {
        list: jest.fn(),
        get: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    mockDocs = {
      documents: {
        get: jest.fn(),
        create: jest.fn(),
        batchUpdate: jest.fn(),
      },
    };
    service = new DriveService(mockDrive, mockDocs, rootId);
  });

  describe('getFolderId', () => {
    test('should return cached folder ID if available', async () => {
      service.folderCache.set('cached-folder', 'cached-id');
      const id = await service.getFolderId('cached-folder');
      expect(id).toBe('cached-id');
    });

    test('should search for folder in root if not cached', async () => {
      mockDrive.files.list.mockResolvedValue({
        data: {
          files: [{ id: 'found-id', name: 'search-folder' }],
        },
      });

      const id = await service.getFolderId('search-folder');

      expect(id).toBe('found-id');
      expect(mockDrive.files.list).toHaveBeenCalledWith(expect.objectContaining({
        q: expect.stringContaining(`name = 'search-folder'`),
        q: expect.stringContaining(`'${rootId}' in parents`),
      }));
    });

    test('should create folder if not found', async () => {
      mockDrive.files.list.mockResolvedValue({
        data: { files: [] }, // Not found
      });
      mockDrive.files.create.mockResolvedValue({
        data: { id: 'new-folder-id', name: 'new-folder' },
      });

      const id = await service.getFolderId('new-folder');

      expect(id).toBe('new-folder-id');
      expect(mockDrive.files.create).toHaveBeenCalledWith(expect.objectContaining({
        requestBody: expect.objectContaining({
          name: 'new-folder',
          parents: [rootId],
        }),
      }));
    });
  });

  describe('writeFile', () => {
    test('should create new file if no fileId provided', async () => {
      // Mock folder resolution
      service.getFolderId = jest.fn().mockResolvedValue('folder-id');

      mockDocs.documents.create.mockResolvedValue({
        data: { documentId: 'new-doc-id' },
      });
      mockDocs.documents.batchUpdate.mockResolvedValue({});
      mockDrive.files.update.mockResolvedValue({});

      const result = await service.writeFile('New Doc', 'Content', 'folder-name');

      expect(result.id).toBe('new-doc-id');
      expect(result.action).toBe('created');
      expect(mockDocs.documents.create).toHaveBeenCalled();
      expect(mockDrive.files.update).toHaveBeenCalledWith(expect.objectContaining({
        fileId: 'new-doc-id',
        addParents: 'folder-id',
      }));
    });

    test('should update existing file if fileId provided', async () => {
      mockDocs.documents.batchUpdate.mockResolvedValue({});
      mockDrive.files.update.mockResolvedValue({});

      const result = await service.writeFile('Updated Title', 'New Content', 'folder-name', 'existing-id');

      expect(result.id).toBe('existing-id');
      expect(result.action).toBe('updated');
      expect(mockDocs.documents.batchUpdate).toHaveBeenCalled();
      // Ensure we update title
      expect(mockDrive.files.update).toHaveBeenCalledWith(expect.objectContaining({
        fileId: 'existing-id',
        requestBody: { name: 'Updated Title' },
      }));
    });
  });
});
