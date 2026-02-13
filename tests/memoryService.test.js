import { jest } from '@jest/globals';
import { MemoryService } from '../src/services/memoryService.js';

describe('MemoryService', () => {
  let mockSupabase;
  let service;

  // Specific builders
  let sessionsBuilder;
  let projectsBuilder;
  let lessonsBuilder;
  let feedbackBuilder;

  beforeEach(() => {
    // Helper to create a chainable mock builder
    const createBuilder = () => {
      const builder = {};
      // Common methods
      builder.select = jest.fn().mockReturnThis();
      builder.insert = jest.fn().mockReturnThis();
      builder.update = jest.fn().mockReturnThis();
      builder.delete = jest.fn().mockReturnThis();
      builder.eq = jest.fn().mockReturnThis();
      builder.neq = jest.fn().mockReturnThis();
      builder.ilike = jest.fn().mockReturnThis();
      builder.or = jest.fn().mockReturnThis();
      builder.is = jest.fn().mockReturnThis();
      builder.order = jest.fn().mockReturnThis();
      builder.limit = jest.fn().mockReturnThis();
      builder.single = jest.fn();

      // Allow awaiting the builder directly
      builder.then = (resolve, reject) => {
        // Default resolution if not mocked
        resolve({ data: [], error: null });
      };

      return builder;
    };

    sessionsBuilder = createBuilder();
    projectsBuilder = createBuilder();
    lessonsBuilder = createBuilder();
    feedbackBuilder = createBuilder();

    mockSupabase = {
      from: jest.fn((table) => {
        switch (table) {
          case 'sessions': return sessionsBuilder;
          case 'projects': return projectsBuilder;
          case 'creative_memory': return lessonsBuilder;
          case 'feedback': return feedbackBuilder;
          default: return createBuilder();
        }
      }),
    };

    service = new MemoryService(mockSupabase);
  });

  describe('startSession', () => {
    test('should start a session and return context', async () => {
      // Mock responses
      sessionsBuilder.limit.mockResolvedValue({ data: [{ id: 'old-session' }] });
      projectsBuilder.order.mockResolvedValue({ data: [{ id: 'proj-1' }] });
      lessonsBuilder.limit.mockResolvedValue({ data: [{ id: 'lesson-1' }] });

      // Insert new session (mock single() on sessionsBuilder)
      sessionsBuilder.single.mockResolvedValue({ data: { id: 'new-session-id' } });

      const result = await service.startSession();

      expect(result.session.id).toBe('new-session-id');
      expect(result.recentSessions.length).toBe(1);
      expect(result.activeProjects.length).toBe(1);
      expect(result.lessons.length).toBe(1);
    });
  });

  describe('recordLesson', () => {
    test('should insert lesson into DB', async () => {
      lessonsBuilder.single.mockResolvedValue({ data: { id: 'lesson-id' } });

      const result = await service.recordLesson('Test Lesson', 'voice', true, 'Test Project');

      expect(result.id).toBe('lesson-id');
      expect(lessonsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({
        content: 'Test Lesson',
        category: 'voice',
        worked: true,
      }));
    });
  });

  describe('getProject', () => {
    test('should return project and feedback', async () => {
      projectsBuilder.single.mockResolvedValue({ data: { id: 'p1', name: 'Proj 1' } });
      feedbackBuilder.limit.mockResolvedValue({ data: [{ id: 'f1' }] });

      const result = await service.getProject('Proj 1');

      expect(result.project.name).toBe('Proj 1');
      expect(result.feedback.length).toBe(1);
    });

    test('should return null if project not found', async () => {
      projectsBuilder.single.mockResolvedValue({ data: null });

      const result = await service.getProject('Unknown');

      expect(result).toBeNull();
    });
  });
});
