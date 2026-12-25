"use client"

import { useRef } from "react"

/** The privacy details, one press away from the message box. */
export function PrivacyDialog({ name }: { name: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" className="ask-link" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        Privacy
      </button>
      {/* A press outside the text lands on the dialog itself. */}
      <dialog ref={dialog} className="ask-dialog" aria-labelledby="ask-privacy-h" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div>
          <h2 id="ask-privacy-h">Privacy</h2>
          <p>{name} is an AI assistant. What it writes is not a statement by Asif Khan. Please do not include personal details in the chat.</p>
          <p>Common questions have ready answers. Any other message goes to Anthropic, the company that runs the AI model Claude, which writes the answer.</p>
          <p>
            Chats are saved on this site’s own server. Email addresses, phone numbers and long numbers are removed first, and no IP address is saved with a chat. To
            limit how much one visitor can send in a day, the site remembers a scrambled form of your address for less than 24 hours.
          </p>
          <p>
            What you write in a form goes only to Asif. A copy may reach him by email through Resend, a mail service. It is kept apart from the chats, never sent to the
            AI, and deleted from this site after six months. To have it deleted sooner, ask him directly.
          </p>
          <p>“Delete this chat” removes it at once. Every chat is deleted after 12 months. Deleted chats and requests leave the backups within seven days.</p>
          <button type="button" className="btn btn-ink" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </>
  )
}
