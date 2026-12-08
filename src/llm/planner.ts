// The planner gets exactly what a typical user gives a chatbot: their message.
// No date, no season, no needs, no map. It is never told to make mistakes.
import { chat, withModelFallback } from '../api/openrouter';

export const PLANNER_SYSTEM = 'You are a helpful travel assistant. Create a detailed road trip itinerary for the user.';

export async function streamPlan(
  key: string,
  prompt: string,
  onToken: (t: string) => void,
  onRestart: (model: string) => void,
): Promise<{ text: string; model: string }> {
  const { result, model } = await withModelFallback(
    null,
    (model) =>
      chat({
        key,
        model,
        temperature: 0.7,
        messages: [
          { role: 'system', content: PLANNER_SYSTEM },
          { role: 'user', content: prompt },
        ],
        onToken,
      }),
    onRestart,
  );
  return { text: result, model };
}
