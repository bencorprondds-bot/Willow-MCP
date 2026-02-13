import { jest } from '@jest/globals';
import { ChorusService } from '../src/services/chorusService.js';

describe('ChorusService', () => {
  let mockAnthropic;
  let mockSupabase;
  let service;

  beforeEach(() => {
    mockAnthropic = {
      messages: {
        create: jest.fn(),
      },
    };
    // Supabase chaining mock
    const mockQueryBuilder = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
    };
    mockSupabase = {
      from: jest.fn().mockReturnValue(mockQueryBuilder),
    };
    service = new ChorusService(mockAnthropic, mockSupabase);
  });

  describe('getPersonas', () => {
    test('should fetch personas from Supabase', async () => {
      const mockQueryBuilder = mockSupabase.from();
      mockQueryBuilder.select.mockResolvedValue({
        data: [{ key: 'test_p', name: 'Test Persona', prompt: 'Prompt' }],
        error: null,
      });

      const personas = await service.getPersonas();
      expect(personas.test_p).toBeDefined();
      expect(personas.test_p.name).toBe('Test Persona');
    });

    test('should fallback to defaults if Supabase fails', async () => {
      const mockQueryBuilder = mockSupabase.from();
      mockQueryBuilder.select.mockResolvedValue({
        data: null,
        error: { message: 'DB Error' },
      });

      const personas = await service.getPersonas();
      expect(personas.harsh_critic).toBeDefined(); // Default
    });
  });

  describe('getFeedback', () => {
    test('should call Anthropic with correct prompt', async () => {
      // Mock getPersonas to return a specific persona
      jest.spyOn(service, 'getPersonas').mockResolvedValue({
        mypersona: { name: 'My Persona', prompt: 'My Prompt' },
      });

      mockAnthropic.messages.create.mockResolvedValue({
        content: [{ text: 'Feedback content' }],
      });

      const result = await service.getFeedback('My writing', 'mypersona');

      expect(result.feedback).toBe('Feedback content');
      expect(mockAnthropic.messages.create).toHaveBeenCalledWith(expect.objectContaining({
        system: 'My Prompt',
        messages: expect.arrayContaining([
          expect.objectContaining({ content: expect.stringContaining('My writing') }),
        ]),
      }));
    });
  });
});
