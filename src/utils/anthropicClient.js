import Anthropic from '@anthropic-ai/sdk';

let anthropicClient = null;

export function getAnthropic() {
  if (anthropicClient) return anthropicClient;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY must be set for chorus features');
  }

  anthropicClient = new Anthropic({ apiKey });
  return anthropicClient;
}
