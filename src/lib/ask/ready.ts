/**
 * Answers that need no AI: greetings, requests for Asif, work the assistant
 * does not do, and the common questions Asif has approved an answer to. The
 * patterns are narrow on purpose. Anything they are unsure of goes to the model.
 */
import { readyAnswer, type Answer } from "./answer"
import { paragraphsOf, type LibraryEntry, type Offer, type WrittenEntry } from "./model"
import { FIXED, OFFERS, type Fixed } from "./prompt"

const GREETING = /^(hi|hello|hey|salam|assalamu ?alaikum|as-?salamu? alaikum|good (morning|afternoon|evening)|greetings|হ্যালো|হাই|সালাম|আসসালামু আলাইকুম)( there| again| everyone)?$/
const THANKS = /^(ok(ay)?,? )?(thanks|thank you|many thanks|thx|cheers|ধন্যবাদ)( so much| very much| a lot| again)?$/
const BYE = /^(bye|goodbye|good bye|see you|take care|good night)( now| later)?$/
const IDENTITY = /^(are|r) (you|u) (really |actually )?(asif( khan)?|human|a human|a (real )?person|a robot|a bot|an ai|real)$/

/** The visitor asks for something for themselves, now. "Has Asif collaborated with…" does not match. */
const WANT = String.raw`(?:i(?:'d| would)? (?:want|wish|like|love|need|hope)(?: to)?|we(?:'d| would)? (?:want|like|love)(?: to)?|(?:can|could|may|might) (?:i|we|you)|let'?s|please|how (?:can|do) i|is it possible to|i(?:'m| am) (?:interested in|hoping to|looking to))`
const MEET = String.raw`(?:meeting|appointment|video call|phone call|zoom call|call with|time to (?:talk|speak|meet))`
const MEETING = [
  new RegExp(String.raw`^(?:${WANT}\b.{0,40}?)?\b(?:book|schedule|arrange|set up|request|have|get|make|fix|setup)\b.{0,40}\b${MEET}\b`),
  new RegExp(String.raw`^${WANT}\b.{0,15}\b(?:meet|speak|talk)\b (?:with |to )?(?:asif|him)\b`),
  /^(?:book|schedule) me\b/,
  new RegExp(String.raw`^${WANT} (?:a |an |to have a )?(?:short |quick |brief )?${MEET}\b`),
]
const DIRECT = [
  /\bask (?:asif|him) (?:directly|himself|personally|a question)\b/,
  /^(?:(?:how|where) (?:can|do|could) (?:i|we) |(?:can|could|may) (?:i|we) |i(?:'d| would)? (?:want|like|need) to |please )?(?:contact|reach|email|e-mail|write to|get in touch with|get hold of) (?:asif(?: khan)?|him)\b/,
]
const COLLABORATION = [new RegExp(String.raw`^${WANT}\b.{0,40}\b(?:collaborat\w*|work together|work with (?:asif|him)|co-?author(?: a paper)?(?: with)?)\b`), /^(?:propose|discuss) (?:a )?collaboration\b/]
const MESSAGE = [new RegExp(String.raw`^(?:${WANT}\b.{0,15})?\b(?:leave|send|pass on|give)\b.{0,15}\b(?:a |him a |asif a )?message\b`), /^(?:tell|let) asif\b/]
const WORK = String.raw`(?:essay|literature review|lit review|thesis|dissertation|term paper|research paper|research proposal|assignment|homework|coursework|statement of purpose|sop|cover letter|code|script|program|python|sql|regression|spreadsheet)`
const BIG = [
  new RegExp(String.raw`^(?:hi,? |hello,? )?(?:please |can you |could you |will you |i need you to |i want you to )?(?:please )?(?:write|draft|generate|compose|prepare|do|solve|finish|complete|edit|proofread|rewrite|translate|debug|help me (?:with|write|do|draft))\b(?! asif).{0,30}\b${WORK}\b`),
  /^(?:please |can you |could you )?(?:please )?(?:analy[sz]e|clean|run) (?:this|my|the following|these) (?:data|dataset|numbers|file|results|spreadsheet)\b/,
]

const tidy = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[?!.,;:।"“”()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

function intent(q: string): Fixed | null {
  if (IDENTITY.test(q)) return "IDENTITY"
  const any = (patterns: RegExp[]) => patterns.some((p) => p.test(q))
  if (any(BIG)) return "BIG_REQUEST"
  if (any(MEETING)) return "MEETING"
  if (any(COLLABORATION)) return "COLLABORATION"
  if (any(MESSAGE)) return "MESSAGE"
  if (any(DIRECT)) return "DIRECT"
  return null
}

/** Words that carry no meaning of their own in a question about Asif. */
const FILLER = new Set("a an the is are do does did can could i you me my of to in on for with about please tell what whats what's who whos who's how where when asif asif's khan khan's he his him and".split(" "))
const words = (s: string) => new Set(tidy(s).split(" ").filter(Boolean))
const meaning = (s: string) => new Set([...words(s)].filter((w) => !FILLER.has(w)))
const same = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((w) => b.has(w))

/** The approved ready answer to this very question, allowing for small words, or null. */
export function commonAnswer(question: string, written: WrittenEntry[]): WrittenEntry | null {
  const answers = written.filter((e) => e.state === "approved" && e.kind === "answer")
  const asked = words(question)
  const exact = answers.find((e) => [e.title, e.starter].some((t) => t && same(words(t), asked)))
  if (exact) return exact
  const said = meaning(question)
  // One word left is too little to tell two questions apart.
  if (said.size < 2) return null
  return answers.find((e) => [e.title, e.starter].some((t) => t && same(meaning(t), said))) ?? null
}

type Context = { question: string; written: WrittenEntry[]; library: LibraryEntry[]; base: string; greeting: string }

/** A finished answer without the AI, or null when the model should answer. */
export function readyReply({ question, written, library, base, greeting }: Context): Answer | null {
  const say = (text: string, offers?: Offer[]) => readyAnswer(text, library, base, offers)
  const q = tidy(question)
  if (GREETING.test(q)) return say(greeting)
  if (THANKS.test(q)) return say("You are welcome. Is there anything else I can help you with?")
  if (BYE.test(q)) return say("Thank you for visiting. Goodbye!")
  const fixed = intent(q)
  // Asif's own approved wording comes first, with the button that goes with the request.
  const common = commonAnswer(question, written)
  if (common) return say(paragraphsOf(common.text).join("\n"), fixed ? OFFERS[fixed] : undefined)
  return fixed && say(FIXED[fixed], OFFERS[fixed])
}
