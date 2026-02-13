import { getSupabase } from '../utils/supabaseClient.js';

export class MemoryService {
  constructor(supabaseClient) {
    this.supabase = supabaseClient;
  }

  static initialize() {
    const supabase = getSupabase();
    return new MemoryService(supabase);
  }

  async startSession(projectName = null) {
    // Get recent sessions
    const { data: sessions } = await this.supabase
      .from('sessions')
      .select('*')
      .order('ended_at', { ascending: false })
      .limit(3);

    // Get active projects
    const { data: projects } = await this.supabase
      .from('projects')
      .select('*')
      .neq('status', 'published')
      .order('updated_at', { ascending: false });

    // Get creative preferences
    const { data: lessons } = await this.supabase
      .from('creative_memory')
      .select('*')
      .eq('worked', true)
      .order('created_at', { ascending: false })
      .limit(10);

    let focusProject = null;
    if (projectName) {
      const { data } = await this.supabase
        .from('projects')
        .select('*')
        .ilike('name', `%${projectName}%`)
        .single();
      focusProject = data;
    }

    const { data: session } = await this.supabase
      .from('sessions')
      .insert({
        started_at: new Date().toISOString(),
        project_id: focusProject?.id,
      })
      .select()
      .single();

    return {
      session,
      recentSessions: sessions || [],
      activeProjects: projects || [],
      lessons: lessons || [],
      focusProject,
    };
  }

  async endSession(summary, decisions = [], openQuestions = []) {
    const { data: currentSession } = await this.supabase
      .from('sessions')
      .select('*')
      .is('ended_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .single();

    if (currentSession) {
      await this.supabase
        .from('sessions')
        .update({
          ended_at: new Date().toISOString(),
          summary,
          decisions_made: decisions,
          open_questions: openQuestions,
        })
        .eq('id', currentSession.id);
      return { success: true, sessionId: currentSession.id };
    }
    return { success: false, message: 'No active session found' };
  }

  async getProject(projectName) {
    const { data: project } = await this.supabase
      .from('projects')
      .select('*')
      .ilike('name', `%${projectName}%`)
      .single();

    if (!project) return null;

    const { data: feedback } = await this.supabase
      .from('feedback')
      .select('*')
      .eq('project_id', project.id)
      .order('created_at', { ascending: false })
      .limit(5);

    return { project, feedback: feedback || [] };
  }

  async updateProject(projectName, updates) {
    const { data: existing } = await this.supabase
      .from('projects')
      .select('*')
      .ilike('name', `%${projectName}%`)
      .single();

    if (!existing) return null;

    const finalUpdates = { ...updates, updated_at: new Date().toISOString() };
    await this.supabase
      .from('projects')
      .update(finalUpdates)
      .eq('id', existing.id);

    return { ...existing, ...finalUpdates };
  }

  async createProject(name, description, type) {
    const { data, error } = await this.supabase
      .from('projects')
      .insert({
        name,
        description,
        type: type || 'other',
        status: 'idea',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async listProjects(status = 'all') {
    let query = this.supabase.from('projects').select('*');
    if (status && status !== 'all') {
      query = query.eq('status', status);
    }
    const { data } = await query.order('updated_at', { ascending: false });
    return data || [];
  }

  async recordLesson(lesson, category, worked, projectName) {
    const { data, error } = await this.supabase
      .from('creative_memory')
      .insert({
        content: lesson,
        category,
        worked,
        project_name: projectName,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getLessons(category = 'all', workedOnly = false) {
    let query = this.supabase.from('creative_memory').select('*');
    if (category && category !== 'all') {
      query = query.eq('category', category);
    }
    if (workedOnly) {
      query = query.eq('worked', true);
    }
    const { data } = await query.order('created_at', { ascending: false });
    return data || [];
  }

  async recordFeedback(projectName, source, feedbackText, actedOn = false) {
    const { data: project } = await this.supabase
      .from('projects')
      .select('id')
      .ilike('name', `%${projectName}%`)
      .single();

    const { data, error } = await this.supabase.from('feedback').insert({
      project_id: project?.id,
      project_name: projectName,
      source,
      feedback: feedbackText,
      acted_on: actedOn,
      created_at: new Date().toISOString(),
    }).select().single();

    if (error) throw error;
    return data;
  }

  async searchMemory(query) {
    // Parallel searches
    const [projects, lessons, sessions] = await Promise.all([
      this.supabase.from('projects')
        .select('*')
        .or(`name.ilike.%${query}%,description.ilike.%${query}%,notes.ilike.%${query}%`),
      this.supabase.from('creative_memory')
        .select('*')
        .ilike('content', `%${query}%`),
      this.supabase.from('sessions')
        .select('*')
        .ilike('summary', `%${query}%`),
    ]);

    return {
      projects: projects.data || [],
      lessons: lessons.data || [],
      sessions: sessions.data || [],
    };
  }
}
