// Requests for code and weights contain no question text. Inference runs here.
let engine;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") {
      const { CreateMLCEngine } = await import(
        "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js"
      );
      const model = data.halfPrecision
        ? "Qwen2.5-1.5B-Instruct-q4f16_1-MLC"
        : "Qwen2.5-0.5B-Instruct-q4f32_1-MLC";
      engine = await CreateMLCEngine(
        model,
        {
          initProgressCallback(report) {
            self.postMessage({
              type: "progress",
              progress: report.progress,
              message: report.text,
            });
          },
        },
        { context_window_size: 2048 },
      );
      self.postMessage({ type: "ready" });
    } else if (data.type === "ask" && engine) {
      const stream = await engine.chat.completions.create({
        messages: data.messages,
        temperature: 0.2,
        max_tokens: 100,
        stream: true,
      });
      let text = "";
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) {
          text += delta;
          self.postMessage({ type: "writing", text });
        }
      }
      self.postMessage({ type: "answer", text: text.trim() });
    }
  } catch {
    self.postMessage({ type: "error" });
  }
};
