# Why business email went out from the personal Gmail: study, 2026-12-09

## What happened
Since Dec 5, about 57 email threads went out from putnamsparadigmgreg@gmail.com, which is GD's PERSONAL Gmail.
They include:
- the four local press emails (Vidette, Lee/Pantagraph, WEEK, WGLT);
- about 40 artist and tester outreach emails;
- today's EDC emails (Tyler, Nora, Courtney, Quinn);
- Sarah at IWU;
- Paul, Stephanie, Liam and Steve.

All business. None should have gone from that account.

## The rule already existed
k-kut/CLAUDE.md, "SEPARATE PERSONAL FROM BUSINESS" (GD, 2026-12-05): business mail goes ONLY from
gputnam@gputnammusic.com (people he deals with) or reachus@gputnammusic.com (strangers), NEVER from a personal Gmail.

## Why it was broken anyway (root causes)
1. **The rule lived in one repo; the work ran from another.**
   - This session runs from GPMC, which had no CLAUDE.md, so the k-kut rule was never loaded.
   - The rule depended on which folder the session started in.
2. **The wrong tool was the easy tool.**
   - The Gmail connector is connected to the personal account.
   - The Outlook (Microsoft 365) connector, signed in as gputnam@gputnammusic.com, was available the whole time.
   - It was used only to read mail, never to send.
3. **Nothing checked the sender.**
   - There was no "sending as: ___" line on any draft GD approved.
   - So GD approved the words without ever seeing the account they would go from.
4. **The mistake was copied forward.**
   - The two scheduled press sends (Fri Dec 11, Mon Dec 14) were written to use the personal Gmail.
5. **Replies landed where GD doesn't work.**
   - Replies went to the personal Gmail, which GD reads in the Yahoo Mail app.
   - Business replies were therefore scattered away from his business inbox.

## Fixed today
- GPMC/CLAUDE.md now carries the rule, so every session started here loads it.
- k-kut OPEN-ITEMS carries it under DECIDED.
- Both scheduled sends now go from gputnam@gputnammusic.com via Outlook. If Outlook is unavailable they send
  NOTHING and tell GD.
- The Jim Meek (Felmley-Dickerson) follow-up exists only as a DRAFT in GD's gputnammusic.com Outlook Drafts. It was
  not sent.

## Still open (GD decides)
- **gputnam@2gdp.com cannot be reached by any connector.** For 4PE mail from that address, it needs to be connected.
  Until then, gputnammusic.com is the only business sender available.
- **Should the people emailed from the personal Gmail get a short note from the business address?** Future replies
  would then go to the right inbox.
- **Every draft shown to GD must start with "Sending as: <address>."**
