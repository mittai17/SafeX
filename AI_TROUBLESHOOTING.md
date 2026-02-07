# AI Configuration
The AI summary feature relies on the local **Ollama** service running properly.
If you see 'AI Unavailable', ensure:
1.  **Ollama is running**: \`ollama serve\`
2.  **Model is pulled**: \`ollama pull phi3:3.8b\`
3.  **Authentication**: If using the dashboard without login, the backend now supports optional auth for AI features via fallback to the 'Default Corp' tenant.
