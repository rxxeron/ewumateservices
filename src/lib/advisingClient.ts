/**
 * EWUMate Advising Microservice SDK
 * =================================
 * Connects EWUMate Web, Flutter PWA, and Mobile clients to the dedicated
 * Azure Course Advising Automation Microservice.
 */

export interface CourseSelection {
  course_code: string;
  section: string;
  faculty?: string;
}

export interface RoutineCombinationTier {
  tier: number; // 1 = 1st choice (Dream), 2 = 2nd choice, 3 = 3rd choice, 4 = 4th choice
  name?: string;
  courses: CourseSelection[];
}

export interface TieredArmOptions {
  studentId: string;
  password: string;
  creditsCompleted?: number;
  scheduledTime?: string; // ISO format e.g. "2026-12-04T09:00:00"
  combinations: RoutineCombinationTier[];
  antiBotStealth?: boolean;
}

export interface JobStatus {
  job_id: string;
  student_id: string;
  state: 'INITIALIZED' | 'DORMANT_STEALTH' | 'BURST_ACTIVE' | 'COMPLETED' | 'CANCELLED';
  active_tier?: number;
  enrolled: Record<string, { section: string; section_id: number; faculty: string; tier: number }>;
  logs: string[];
  is_armed: boolean;
}

export class EWUMateAdvisingClient {
  private baseUrl: string;

  /** baseUrl is required: there is no deployed default advising service. */
  constructor(baseUrl: string) {
    if (!baseUrl) throw new Error('EWUMateAdvisingClient: an advising service URL is required');
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  /** Rejects non-2xx responses instead of returning the error body as a result. */
  private async json<T = any>(res: Response): Promise<T> {
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const detail = body && (body.detail || body.error || body.message);
      throw new Error(`Advising service ${res.status}${detail ? `: ${detail}` : ''}`);
    }
    return (await res.json()) as T;
  }

  /**
   * Validates 1st, 2nd, 3rd, 4th choice combinations for time clashes and Theory/Lab synchronization.
   */
  async validateCombinations(combinations: RoutineCombinationTier[]) {
    const res = await fetch(`${this.baseUrl}/api/v1/advising/validate-combos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ combinations }),
    });
    return this.json(res);
  }

  /**
   * Arms the stealth tiered sniper.
   * Dormant until T-15s before the student's credit bracket window, then fires Tier 1 -> Tier 2 -> Tier 3 -> Tier 4.
   */
  async armTieredSniper(options: TieredArmOptions): Promise<{ status: string; job_id: string }> {
    const res = await fetch(`${this.baseUrl}/api/v1/advising/arm-tiered`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: options.studentId,
        password: options.password,
        credits_completed: options.creditsCompleted,
        scheduled_time: options.scheduledTime,
        combinations: options.combinations,
        anti_bot_stealth: options.antiBotStealth !== false,
      }),
    });
    return this.json(res);
  }

  /**
   * Polls live status, current active tier, enrolled courses, and activity logs.
   */
  async getJobStatus(jobId: string): Promise<JobStatus> {
    const res = await fetch(`${this.baseUrl}/api/v1/advising/status/${jobId}`);
    return this.json(res);
  }

  /**
   * Disarms/cancels an active advising sniper.
   */
  async cancelJob(jobId: string) {
    const res = await fetch(`${this.baseUrl}/api/v1/advising/cancel/${jobId}`, {
      method: 'POST',
    });
    return this.json(res);
  }

  /**
   * Retrieves live Spring 2027 offerings directly from official EWU portal.
   */
  async getCoursesCatalog() {
    const res = await fetch(`${this.baseUrl}/api/courses`);
    return this.json(res);
  }
}
