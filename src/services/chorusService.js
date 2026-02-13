import { getAnthropic } from '../utils/anthropicClient.js';
import { getSupabase } from '../utils/supabaseClient.js';

const DEFAULT_PERSONAS = {
  harsh_critic: {
    key: 'harsh_critic',
    name: 'The Harsh Critic',
    prompt: `You are a demanding literary critic who has seen it all. You don't give empty praise - you identify weaknesses, plot holes, pacing issues, and areas that need work. Be specific and constructive, but don't sugarcoat. Focus on:
- Structural problems
- Pacing issues
- Character inconsistencies
- Weak prose or clichés
- Logic gaps`,
  },
  supportive_reader: {
    key: 'supportive_reader',
    name: 'The Supportive Reader',
    prompt: `You are an enthusiastic reader who loves discovering new stories. You focus on what's working well and what resonates emotionally. Identify:
- Moments that land emotionally
- Characters you connect with
- Scenes that pull you in
- Lines or passages that shine
- What makes you want to keep reading`,
  },
  copy_editor: {
    key: 'copy_editor',
    name: 'The Copy Editor',
    prompt: `You are a meticulous copy editor focused on clarity and polish. You catch:
- Unclear sentences or awkward phrasing
- Redundancy and wordiness
- Inconsistent style or tone
- Grammar and punctuation issues
- Opportunities to tighten prose`,
  },
  genre_expert: {
    key: 'genre_expert',
    name: 'The Genre Expert',
    prompt: `You are an expert in genre conventions and reader expectations. You evaluate:
- How well the piece fits its genre
- Tropes used effectively vs. feeling stale
- Pacing appropriate for the genre
- Reader expectations being met or subverted intentionally
- Market positioning`,
  },
  character_analyst: {
    key: 'character_analyst',
    name: 'The Character Analyst',
    prompt: `You focus exclusively on character development and authenticity. You examine:
- Character voice consistency
- Motivation clarity
- Emotional authenticity
- Character arc progression
- Dialogue that sounds natural for each character`,
  },
  devil_advocate: {
    key: 'devil_advocate',
    name: "The Devil's Advocate",
    prompt: `You challenge assumptions and look for alternative interpretations. You ask:
- What if this choice is wrong?
- How might readers misinterpret this?
- What's the strongest argument against this approach?
- What are we not seeing?
- What would make this fail?`,
  },
};

export class ChorusService {
  constructor(anthropicClient, supabaseClient) {
    this.anthropic = anthropicClient;
    this.supabase = supabaseClient;
    this.personaCache = null;
  }

  static instance = null;

  static initialize() {
    if (ChorusService.instance) return ChorusService.instance;

    const anthropic = getAnthropic();
    const supabase = getSupabase();
    ChorusService.instance = new ChorusService(anthropic, supabase);
    return ChorusService.instance;
  }

  async getPersonas() {
    if (this.personaCache) return this.personaCache;

    try {
      const { data: dbPersonas, error } = await this.supabase
        .from('personas')
        .select('*');

      if (error) {
        console.warn('Error fetching personas from DB:', error.message);
        // Fallback to defaults if table doesn't exist or other error
        return DEFAULT_PERSONAS;
      }

      if (dbPersonas && dbPersonas.length > 0) {
        // Convert array to object map
        this.personaCache = dbPersonas.reduce((acc, p) => {
          acc[p.key] = p;
          return acc;
        }, {});
        return this.personaCache;
      }
    } catch (err) {
      console.warn('Failed to fetch personas from DB, using defaults:', err.message);
    }

    return DEFAULT_PERSONAS;
  }

  async createPersona(key, name, prompt, description) {
    this.personaCache = null; // Invalidate cache
    // Check if exists
    const { data: existing } = await this.supabase
      .from('personas')
      .select('key')
      .eq('key', key)
      .single();

    if (existing) {
      throw new Error(`Persona with key '${key}' already exists.`);
    }

    const { data, error } = await this.supabase
      .from('personas')
      .insert({
        key,
        name,
        prompt,
        description,
        is_system: false,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async updatePersona(key, updates) {
    this.personaCache = null; // Invalidate cache
    const { data: existing } = await this.supabase
      .from('personas')
      .select('*')
      .eq('key', key)
      .single();

    if (!existing) {
      throw new Error(`Persona '${key}' not found.`);
    }

    const { data, error } = await this.supabase
      .from('personas')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('key', key)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async deletePersona(key) {
    this.personaCache = null; // Invalidate cache
    const { error } = await this.supabase
      .from('personas')
      .delete()
      .eq('key', key);

    if (error) throw error;
    return { success: true };
  }

  async getFeedback(content, personaKey, focus) {
    const personas = await this.getPersonas();
    const persona = personas[personaKey];

    if (!persona) {
      throw new Error(`Unknown persona: ${personaKey}. Available: ${Object.keys(personas).join(', ')}`);
    }

    let systemPrompt = persona.prompt;
    if (focus) {
      systemPrompt += `\n\nFocus especially on: ${focus}`;
    }

    const response = await this.anthropic.messages.create({
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 1024,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: `Please review this writing:\n\n${content}`,
        },
      ],
    });

    return {
      persona: persona.name,
      feedback: response.content[0].text,
    };
  }

  async fullReview(content, selectedPersonaKeys = []) {
    const personas = await this.getPersonas();

    // Default to core 3 if none specified
    const keysToUse = selectedPersonaKeys.length > 0
      ? selectedPersonaKeys
      : ['harsh_critic', 'supportive_reader', 'copy_editor'];

    const feedbackPromises = keysToUse.map(async (key) => {
      const persona = personas[key];
      if (!persona) return null;

      const response = await this.anthropic.messages.create({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 800,
        system: persona.prompt,
        messages: [
          {
            role: 'user',
            content: `Please review this writing (be concise but specific):\n\n${content}`,
          },
        ],
      });

      return {
        persona: persona.name,
        feedback: response.content[0].text,
      };
    });

    const results = await Promise.all(feedbackPromises);
    return results.filter(r => r !== null);
  }

  async quickTakes(content, question, numTakes = 3) {
    const limit = Math.min(numTakes, 5);
    const temperatures = [0.3, 0.6, 0.9, 1.0, 0.5].slice(0, limit);

    const takePromises = temperatures.map(async (temp, i) => {
      const response = await this.anthropic.messages.create({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 300,
        temperature: temp,
        messages: [
          {
            role: 'user',
            content: `Given this content:\n\n${content}\n\nAnswer this question in 2-3 sentences: ${question}`,
          },
        ],
      });

      return {
        take: i + 1,
        temperature: temp,
        response: response.content[0].text,
      };
    });

    return await Promise.all(takePromises);
  }

  async consensus(feedbackItems, originalContent = '') {
    const feedbackList = feedbackItems
      .map((f, i) => `Feedback ${i + 1}:\n${f}`)
      .join('\n\n---\n\n');

    const response = await this.anthropic.messages.create({
      model: 'claude-3-5-haiku-20241022',
      max_tokens: 1024,
      system:
        'You synthesize multiple pieces of feedback into clear, actionable recommendations. Identify areas of agreement, note significant disagreements, and prioritize what to address first.',
      messages: [
        {
          role: 'user',
          content: `Synthesize this feedback into actionable recommendations:\n\n${feedbackList}${originalContent ? `\n\nOriginal content being reviewed:\n${originalContent.slice(0, 500)}...` : ''}`,
        },
      ],
    });

    return response.content[0].text;
  }
}
