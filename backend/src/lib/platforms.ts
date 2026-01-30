export function getPlatformLabel(aiModel?: string | null, aiProvider?: string | null): string {
  const combined = `${aiModel || ''} ${aiProvider || ''}`.toLowerCase()

  if (combined.includes('gpt') || combined.includes('openai') || combined.includes('chatgpt')) {
    return 'ChatGPT'
  }
  if (combined.includes('gemini') || combined.includes('google')) {
    return 'Gemini'
  }
  if (combined.includes('claude') || combined.includes('anthropic')) {
    return 'Claude'
  }
  if (combined.includes('perplexity') || combined.includes('sonar')) {
    return 'Perplexity'
  }
  if (combined.includes('mistral')) {
    return 'Mistral'
  }

  return aiModel || aiProvider || 'Unknown'
}
