import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';

export interface AnalysisResult {
  matchScore: number;
  summary: string;
  matchedSkills: string[];
  missingSkills: string[];
  recommendations: string[];
}

@Injectable()
export class GeminiService {
  constructor(private readonly config: ConfigService) {}

  async analyzeCV(cvText: string, jdText: string, similarityScore: number): Promise<AnalysisResult> {
    const prompt = this.createPrompt(cvText, jdText, similarityScore);
    const initialResponse = await this.generate(prompt);

    try {
      return this.parseResult(initialResponse);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return this.parseResult(
        await this.generate(`${prompt}\n\nReturn ONLY raw valid JSON. Do not use Markdown code fences.`),
      );
    }
  }

  private async generate(prompt: string): Promise<string> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey || apiKey === 'replace_me') {
      throw new ServiceUnavailableException('AI service is not configured.');
    }

    const client = new GoogleGenAI({ apiKey });
    const response = await client.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1200,
      },
    });

    if (!response.text) throw new Error('Gemini returned an empty analysis response.');
    return response.text;
  }

  private createPrompt(cvText: string, jdText: string, similarityScore: number): string {
    return `You are an expert HR analyst and technical recruiter.
Analyze the provided CV against the Job Description.
The semantic similarity score between the two documents is ${similarityScore.toFixed(3)} (0 to 1).
Use this as a signal but apply your own expert judgment.

Respond ONLY with valid JSON matching this exact schema:
{
  "matchScore": <integer 0-100>,
  "summary": <string, 2-3 sentences>,
  "matchedSkills": <string[]>,
  "missingSkills": <string[]>,
  "recommendations": <string[], max 5 items>
}

=== JOB DESCRIPTION ===
${jdText}

=== CANDIDATE CV ===
${cvText}`;
  }

  private parseResult(responseText: string): AnalysisResult {
    const cleaned = responseText.trim().replace(/^```json\s*|\s*```$/g, '');
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object') throw new SyntaxError('Gemini response is not an object.');

    const candidate = parsed as Record<string, unknown>;
    const matchScore = candidate.matchScore;
    if (!Number.isInteger(matchScore) || (matchScore as number) < 0 || (matchScore as number) > 100) {
      throw new SyntaxError('Gemini response has an invalid match score.');
    }

    if (typeof candidate.summary !== 'string' || !candidate.summary.trim()) {
      throw new SyntaxError('Gemini response has an invalid summary.');
    }

    const stringArray = (value: unknown, field: string): string[] => {
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        throw new SyntaxError(`Gemini response has an invalid ${field} array.`);
      }
      return value.map((item) => item.trim()).filter(Boolean);
    };

    const recommendations = stringArray(candidate.recommendations, 'recommendations');
    if (recommendations.length > 5) throw new SyntaxError('Gemini returned too many recommendations.');

    return {
      matchScore: matchScore as number,
      summary: candidate.summary.trim(),
      matchedSkills: stringArray(candidate.matchedSkills, 'matchedSkills'),
      missingSkills: stringArray(candidate.missingSkills, 'missingSkills'),
      recommendations,
    };
  }
}
