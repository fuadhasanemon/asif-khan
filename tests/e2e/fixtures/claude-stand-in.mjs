/**
 * Stands in for the Claude API in the /ask test: replies by a word in the
 * question. It checks nothing about the real model.
 */
import { createServer } from "node:http"

const NOT_ON_RECORD = "Asif has not published a position on this, and I would rather say so than guess. You can send him this question below."

createServer(async (req, res) => {
  let body = ""
  for await (const chunk of req) body += chunk
  const send = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" })
    res.end(JSON.stringify(data))
  }
  if (req.method !== "POST") return send(200, { ok: true })
  const { messages, model, output_config } = JSON.parse(body)
  const reply = (content) => ({ id: "msg", type: "message", role: "assistant", model, stop_reason: "end_turn", stop_sequence: null, content, usage: { input_tokens: 9000, output_tokens: 200 } })
  // The small request that turns a question into searches.
  if (output_config?.format) return send(200, reply([{ type: "text", text: JSON.stringify({ searches: /tea/.test(body) ? ["tea trade", "tea ceremony"] : [] }) }]))
  const entries = messages[0].content.filter((b) => b.type === "search_result")
  const question = messages.at(-1).content.at(-1).text
  const cite = (word) => {
    const i = entries.findIndex((e) => e.title.includes(word))
    return [{ type: "search_result_location", search_result_index: i, source: entries[i].source, title: entries[i].title, cited_text: "", start_block_index: 0, end_block_index: 1 }]
  }
  if (/capital of France/.test(question)) return send(200, reply([{ type: "text", text: "[GENERAL] Paris is the capital of France." }]))
  if (/books say about tea/.test(question))
    return send(200, reply([
      { type: "text", text: "Okakura (1906) treats tea as a way of life.", citations: cite("PDF page 2") },
      { type: "text", text: " " },
      { type: "text", text: "Kurlansky (2002) writes about its trade instead.", citations: cite("PDF pages 7–8") },
    ]))
  if (/broken/.test(question)) return send(400, { type: "error", error: { type: "invalid_request_error", message: "no" } })
  let content = [{ type: "text", text: NOT_ON_RECORD }]
  if (/Belt and Road/.test(question))
    content = [
      { type: "text", text: "In this article, Asif and his coauthors argue from the economic record.", citations: cite("Belt and Road") },
      { type: "text", text: "\n\nThe election dataset is a separate work, at https://doi.org/10.7910/DVN/TDDBMX.", citations: cite("Election Commission") },
    ]
  if (/markup/.test(question)) content = [{ type: "text", text: `<img src=x onerror="document.title='broken in'"> [a prize](https://evil.example/x) and [this](javascript:alert(1))`, citations: cite("Belt and Road") }]
  if (/repeat/.test(question)) content = [{ type: "text", text: `Turn ${(messages.length + 1) / 2}: ${question}` }]
  setTimeout(
    () => send(200, reply(content)),
    /slow/.test(question) ? 1500 : 50,
  )
}).listen(Number(process.argv[2]))
