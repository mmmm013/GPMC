# Rules that load first in every session

## Email senders (GD, 2026-12-09, final)

- **putnamsparadigmgreg@gmail.com and putnamsparadigm@gmail.com are PERSONAL and BANNED from all work.**
  - Never send from them.
  - Never send TO them, not even "PRINT:" emails.
  - Never use the Gmail connector to send, draft or reply.
  - A hook in .claude/settings.json blocks it.
- **gputnam@2gdp.com is GD's ONLY business email** (GD, 2026-12-09, said four times).
- **4PE business goes ONLY from gputnam@2gdp.com.**
  - Not from gputnammusic.com, and not from Gmail.
  - No connector can send from 2gdp.com yet, so NOTHING 4PE goes out until one can.
  - Never substitute another address, EXCEPT (GD, 2026-12-09, "write that exception into the rules"):
    "Don't hold them. Send them all. They do know G Putnam Music." Until 2gdp.com can send, 4PE mail to people
    who already know G Putnam Music may go from gputnam@gputnammusic.com (his cards say gputnammusic.com).
- **G Putnam Music business goes from gputnam@gputnammusic.com**, using the Microsoft 365 / Outlook connector.
  - Strangers see only reachus@gputnammusic.com.
- **Every draft shown to GD starts with "Sending as: <address>".**

## How gputnam@2gdp.com works (checked 2026-12-09)

- **Sending:** mc-vektor (2gdp.com) sends as "Gregory D. Putnam <gputnam@2gdp.com>" through Resend, in
  lib/k-mail/send.ts (sendFrom2gdp, OWNER_FROM). It only sends from inside the deployed site. No connector of
  Claude's can send as it.
- **Receiving:** 2gdp.com mail goes to Resend (MX receive.forge.rmta.net), then to app/api/k-mail/inbound. That
  saves each message and forwards mail from people to the secret STEER_AI_INBOX. There is no mailbox to log into.

## The two lanes (GD, 2026-12-09)

- **The music lane:** k-kut.com and G Putnam Music, which focus totally on music, the FMs and the MEANTs.
- **The business lane:** 2gdp.com, the Vektor, which is 4PE and everything for running a business.
- The music side was the prototype for the business side.
- **A business can use music:** offering a client the TUGs for its greetings is business work, done in the business
  lane. Never confuse the two lanes, and never mix their senders, inboxes or records.

## 4PE never replaces apps (GD, 2026-12-10)

- "I keep saying replace apps. We don't replace. We use the information, the process of it."
- Businesses keep Toast, Square, QuickBooks and the other national apps. 4PE takes their information and puts the
  reporting in one place, off the national networks.
- 4PE Local is offered THROUGH community banks and credit unions. A bank adopts its own counties. Tiers are 1–2,
  3–5, 6–14, 15–19, 20–49, and 50 case by case. No loan is ever required. The bank sees totals only.
  NOT exclusive (GD, 2026-12-10): "We're not going to do one bank or the other" — every local bank and credit union
  may offer it, in the same area.
  Sheet: walk-in/bank-offer.html, and "Sheet - Bank Offer (4PE Local).pdf" in the 4PE folder.

## 4PE: local, local, human; a playground in every space (GD, 2026-12-10)

- The two main points: "we keep it local and we are local." And "We maintain 'human'."
- The aim (GD, 2026-12-10): "It's end results we want to attain. We want to focus. We want to protect."
- Every 4PE and mini 4PE space must have a playground: try A, B, C and compare (mc-vektor PR 79).
  Bots on 4PE: undecided ("I hope bots are on there too, but we'll see").
- Clinicians: 4PE space data is locked on the device, then stored as ciphertext in 2gdp.com's private Vercel Blob
  store. It is NOT offline. Never call it offline or "the safest in the world". Never call it HIPAA-compliant until a
  business associate agreement and a review are done.

## Never ask GD for secrets (GD, 2026-12-09)

- Never ask GD to paste a key, token or secret.
- The 2gdp.com send door stays locked until a way exists that needs nothing from him.
- Until then, give him drafts to send himself.

## One home for 4PE documents (GD, 2026-12-09)

- Every 4PE document goes into the **4PE** folder in GD's OneDrive
  (netorg6140919-my.sharepoint.com/personal/gputnam_gputnammusic_com/Documents/4PE).
- Folder ids:
  - drive `b!lDUM4hti7Uuz2UYhPKTzfHRBYSJaNwxApD7GEXq0FDYoH9Ori5HhQJRCW0Gi4siF`
  - folder `01AMGNAWZIPAHIMFUB6NCK7GN3XS7JOPDE`
- Covers the implementation steps, patents and review docs, and every walk-in sheet.
- Each new sheet or document is uploaded there the moment it is made, as "Sheet - <Company>.pdf" and so on.

## allhmn.org: the All Human mark (GD's own, 2026-12-09: "it's mine, and I've done all the work")

- allhmn.org is GD's live site for the All Human mark, meaning made by people, never AI. Its page lives in the
  k-kut repo at app/allhmn, guarded by scripts/audit-allhmn-promise-page.mjs, and the mark is on his tracks.
- When the mark comes up, link https://allhmn.org; never describe it as new or unbuilt.
- Permission to add the mark to collaborators' work was asked on 2026-12-09 of Michael Scherer and Clay Gunn
  (reply "I agree"). Watch for their replies.
