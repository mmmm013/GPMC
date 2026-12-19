# What the private page promises, and the test that proves each

GD, 2026-12-05: "Is there any way to test these claims ... someone has to stand for the truth. There has to be integrity."

Every sentence on trudaze.com/l/&lt;token&gt; that promises something is listed here, word for word, with the tests that prove it. `{name}` is the friend's first name as it appears on Greg's side. `npm test` fails if:

- a promise sentence on the page is not listed here (tests/promises.test.mjs › every promise on the page is listed in PROMISES.md),
- a sentence listed here is no longer on the page (› every promise in PROMISES.md is on the page),
- a listed test does not exist (› every promise in PROMISES.md names tests that exist), or
- any listed test fails.

The tests run against the page's in-memory store, and against the real SQL functions on a throwaway local Postgres (tests/line-sql.test.mjs; never production). CI requires the SQL tests to run (`TRUDAZE_REQUIRE_SQL_TESTS=1`).

## The friend's page

P1. "Private to you. Greg can't see it unless you invite him." — proof: tests/promises.test.mjs › P1 only the friend link reads the page without an invite; tests/line-sql.test.mjs › SQL: an uninvited owner link is refused the contents
P2. "Right now Greg can't see anything here." — proof: tests/promises.test.mjs › P2 an uninvited owner link is refused the contents; tests/line-sql.test.mjs › SQL: an uninvited owner link is refused the contents
P3. "Greg can see this page now and can write to you in You and Greg. You can stop sharing with Greg any time." — proof: tests/promises.test.mjs › P3 inviting shows the page to Greg and stopping hides it again; tests/line-sql.test.mjs › SQL: only the friend can invite, inviting shows the notes, stopping hides them again
P4. "Rather talk than type? Tap the box, then tap the microphone on your phone's keyboard. Your phone does the listening, the same way it does for a text message. This page never gets a recording, only the words." — proof: tests/promises.test.mjs › P4 the page never asks for the microphone and the server takes only text
P5. "No AI is used here. What you write is kept exactly as you wrote it." — proof: tests/promises.test.mjs › P5 nothing on the page calls an outside service or AI; tests/promises.test.mjs › P5 what is written is shown back exactly as written
P6. "Greg can't see this until you invite him. What you write waits here." — proof: tests/promises.test.mjs › P2 an uninvited owner link is refused the contents; tests/promises.test.mjs › P6 notes written before an invite wait and show once invited
P7. "Just the two of you. Greg's notes to you show up here too." — proof: tests/promises.test.mjs › P7 only the two links open the page and the friend sees notes from Greg; tests/line-sql.test.mjs › SQL: another line never reaches this line
P8. "It never pings you. No reminders, no emails, no texts." — proof: tests/promises.test.mjs › P8 nothing here can send a message, a notification or an email
P9. "Sealed before it's stored. Everything you write is encrypted before it reaches the database, so the stored copy can't be read as it sits there." — proof: tests/promises.test.mjs › P9 notes are sealed before they leave the server; tests/line-sql.test.mjs › SQL: stored notes are sealed and the stored copy does not contain the words; tests/line-sql.test.mjs › SQL: the anon key cannot touch the tables directly
P10. "No login, no app. This link is the only key, so please keep it to yourself: anyone who has it can open this page." — proof: tests/promises.test.mjs › P10 no login and no app, the link alone opens the page
P11. "Erase everything any time." — proof: tests/promises.test.mjs › P11 erase leaves nothing; tests/line-sql.test.mjs › SQL: erase leaves nothing and only the friend can erase
P12. "This erases your vision and every note between you and Greg, for good, and stops sharing with Greg. It can't be undone." — proof: tests/promises.test.mjs › P11 erase leaves nothing; tests/line-sql.test.mjs › SQL: erase leaves nothing and only the friend can erase

## A solo page (Greg's own: no second person)

P16. "Private to you. No other link opens this page." — proof: tests/promises.test.mjs › P16 a solo page opens only for its own link and cannot be shared; tests/line-sql.test.mjs › SQL: a solo line opens only for its own link and cannot be shared
P17. "This erases everything on this page, for good. It can't be undone." — proof: tests/promises.test.mjs › P17 erase on a solo page leaves nothing; tests/line-sql.test.mjs › SQL: erase leaves nothing and only the friend can erase

## Greg's side

P13. "This page is private to {name}. You can't see what's on it unless {name} invites you." — proof: tests/promises.test.mjs › P2 an uninvited owner link is refused the contents; tests/line-sql.test.mjs › SQL: an uninvited owner link is refused the contents; tests/line-sql.test.mjs › SQL: the name on the owner side comes from the line
P14. "{name} invited you. You can read this page and write in You and {name}. {name} can stop sharing any time." — proof: tests/promises.test.mjs › P3 inviting shows the page to Greg and stopping hides it again; tests/line-sql.test.mjs › SQL: only the friend can invite, inviting shows the notes, stopping hides them again
P15. "What {name} has written. Only {name} can add here." — proof: tests/promises.test.mjs › P15 only the friend can add to the vision; tests/line-sql.test.mjs › SQL: only the friend can invite, inviting shows the notes, stopping hides them again

## Words the page must never use

"off the network", "no back door", "can't be hacked" (or "cannot be hacked", "unhackable", "100% secure"). — proof: tests/promises.test.mjs › the page never uses words it cannot stand behind

## What these tests cannot prove

Said plainly, so nobody is told more than is true:

- **The operator can still reach the data outside this page.** "Greg can't see it" is enforced for Greg's *link*, in the database functions. The person who runs the site holds the server secret that seals the notes (`TRUDAZE_LINE_SECRET`, in Vercel) and full admin rights on the database. With both, notes could be unsealed outside the page. No test can rule that out; it is a matter of trust in whoever holds those keys. Moving the seal into the friend's own browser (a key only their link carries) would close it, and is a separate decision.
- **The live database runs the functions in the migrations.** The SQL tests run the committed SQL on a local throwaway Postgres. They prove the SQL, not that production has had it applied. Check after applying: `select proname, md5(prosrc) from pg_proc where proname like 'trudaze_line%';` against the same query on the test database.
- **The phone's keyboard microphone is the phone's.** The page never gets a recording, and it never asks for the microphone (tested). What the phone maker's dictation does with the sound is outside this page.
- **Anyone holding the link can open it.** That is the promise in P10, stated on the page, not a protection.

## The home-screen app (`/app`: setup and the Today screen)

The icon on the phone's home screen opens `/app/` (the manifest's `start_url`). The first time, it walks through setup, one question per screen; after that it opens on the Today screen. Its promise sentences are marked `data-promise` in `src/app/index.html`, listed here with an `A` number, and checked the same way by tests/app.test.mjs (› every promise on the app is listed in PROMISES.md, › every A promise in PROMISES.md is on the app and names tests that exist).

A1. "Your name stays on this phone. It is never sent anywhere." — proof: tests/app.test.mjs › A1 the name is kept on the phone and never goes into a request
A2. "For the weather, TruDaze asks Open-Meteo, a free weather service, about the town you choose. Nothing else goes with it." — proof: tests/app.test.mjs › A2 the weather request carries only the town map position; tests/app.test.mjs › A2 the app talks only to its own server and Open-Meteo
A3. "Your email and calendar are read only while this screen is open. They are never saved." — proof: tests/app.test.mjs › A3 only a sealed key per account is stored, never mail or calendar
A7. "Only you have access. Your email and calendar show only on the phone you signed in on." — proof: tests/app.test.mjs › A7 each person sees only their own calendar and mail, and two taps delete only their own; tests/app.test.mjs › A12 every key is locked with the key on the phone, the owner too
A4. "TruDaze only reads. It cannot send, change or delete your email or calendar." — proof: tests/app.test.mjs › A4 Microsoft is asked for read-only permission and nothing can send
A5. "Your body marks stay on this phone. They are never sent anywhere." — proof: tests/app.test.mjs › A5 the body marks are kept on the phone and never go into a request; tests/app.test.mjs › A5 his own chip words never leave the phone; tests/body-browser.test.mjs › A5 in a real browser, marking the body sends nothing that carries a mark
A6. "This deletes every body mark and your own buttons kept on this phone, for good. It can't be undone, unless you saved a copy first (History, then Save a copy of my marks)." — proof: tests/app.test.mjs › A6 deleting the body history leaves nothing

### How your things stay private (the pop-up, and the help page's topic 6)

GD, 2026-12-17, approved word for word ("Yes, fix the code and switch on both"). Shown in a pop-up opened from "How your things stay private" on the Today screen and in Settings, shown once by itself at "You're set", and as its own topic on trudaze.com/help#private. Not on the private pages (/l/…), which have their own promises above. The code was changed to make them true: the account's address is no longer stored (Settings asks Microsoft for it each time), the owner's key is sealed with the key on his phone like everyone's (the old server-only seal is retired), and the home page's email form is gone.

A8. "Your things stay on your phone." — proof: tests/app.test.mjs › A9 nothing the person tells TruDaze goes into a request; tests/app.test.mjs › A1 the name is kept on the phone and never goes into a request; tests/app.test.mjs › A5 the body marks are kept on the phone and never go into a request; tests/body-browser.test.mjs › A9 in a real browser, setup and the privacy words send nothing that was typed or chosen
A9. "What you tell TruDaze (your name, your marks, your choices) is kept on your phone, and nowhere else. We can't see it. Nobody can." — proof: tests/app.test.mjs › A9 nothing the person tells TruDaze goes into a request; tests/app.test.mjs › A1 the name is kept on the phone and never goes into a request; tests/app.test.mjs › A5 the body marks are kept on the phone and never go into a request; tests/body-browser.test.mjs › A5 in a real browser, marking the body sends nothing that carries a mark; tests/body-browser.test.mjs › A9 in a real browser, setup and the privacy words send nothing that was typed or chosen
A10. "The internet is only the road." — proof: tests/app.test.mjs › A2 the app talks only to its own server and Open-Meteo; tests/app.test.mjs › nothing read from mail or calendar is stored or logged on the server; tests/app.test.mjs › A11 Settings shows the address Microsoft gives each time, and nothing keeps it
A11. "When you ask for today's weather or your calendar, TruDaze goes out, gets the answer, and brings it back to your phone, like a phone call uses the lines without the lines keeping the call." — proof: tests/app.test.mjs › A2 the weather request carries only the town map position; tests/app.test.mjs › A2 the app talks only to its own server and Open-Meteo; tests/app.test.mjs › A3 only a sealed key per account is stored, never mail or calendar; tests/app.test.mjs › A11 Settings shows the address Microsoft gives each time, and nothing keeps it; tests/app.test.mjs › nothing read from mail or calendar is stored or logged on the server
A12. "What that gives you: nothing about you sits on our computers to be hacked, sold or lost. The one exception: if you allow your calendar and mail, we keep the key that opens it, locked so only your phone can open it, and two taps in Settings delete it." — proof: tests/app.test.mjs › A12 the stored row holds no address, and its id cannot be matched to one without the phone; tests/app.test.mjs › A12 every key is locked with the key on the phone, the owner too; tests/app.test.mjs › A12 the database itself refuses an address or a key the server could open alone, and the waitlist is closed; tests/app.test.mjs › A7 each person sees only their own calendar and mail, and two taps delete only their own; tests/app.test.mjs › the home page has no email form, and nothing on the site writes to the waitlist

A13. "If you left your email for our early list, we keep it only to tell you when TruDaze opens." — proof: tests/app.test.mjs › the home page has no email form, and nothing on the site writes to the waitlist; tests/app.test.mjs › A12 the database itself refuses an address or a key the server could open alone, and the waitlist is closed

A13 was added by GD, 2026-12-18: "Yes, add that privacy pop-up too." It stands right after A12, in the pop-up and on the help page, and nothing else in the words changed.

### My calendar by link

GD, 2026-12-19: "Build the calendar link." · "I want mine connected for sure today." A person pastes the private ICS link Outlook gives when a calendar is published (Settings, then Add my calendar by link). Outlook's links cannot be read by a web page directly, so the phone hands the link to our server (`/api/mycal`, in the body of the request, never in the address), which reads that calendar once, the same way TruDaze reads a town's calendar, and answers today's events. The same words are on the help page, topic 5 and topic 10. This is consistent with A9 to A11: the link is something he tells TruDaze and it is kept on his phone; our server is only the road.

A14. "Your link stays on this phone. To show your events, TruDaze passes it through our server, which keeps nothing and writes nothing down." — proof: tests/app.test.mjs › A14 the calendar link is kept on the phone, and the server keeps and logs nothing; tests/app.test.mjs › A14 the calendar link is read the way town calendars are: today only, in his time zone, each once; tests/body-browser.test.mjs › A14 on an iPhone, the calendar link is saved on the phone, shows the events for today, and can be removed

The words of "Add my calendar by link" as built in PR #193 (the Settings screen, A14 above, help topics 5 and 10) were approved by GD, 2026-12-19: "Wording yes". Change them only with his yes, in all three places.

What these tests cannot prove, for the calendar link:

- **The road leaves ordinary traces outside TruDaze's own code.** Our host (Vercel) records each request to `/api/mycal` for a short time (the address it came from, the time, the page), never the body, so never the link. The calendar's own host (Microsoft) sees our server ask for that calendar, as it would for anyone who has the link.
- **Whoever runs the server could change its code to keep the link.** The tests prove the code that is here keeps and logs nothing (no console, no database, no cache); that a later change does not is trust in whoever holds the server, as for the Outlook key above.
- **Anyone who has the link can read the calendar.** That is how Outlook's published links work. The screen says so ("Keep it to yourself"). Removing it in TruDaze takes it off the phone; only Unpublish in Outlook turns the link itself off.
- **Repeats follow the plain rules a town calendar uses** (daily, weekly on given days, monthly on a day or an nth weekday). A repeat with a rule beyond that shows only on its first date, never a guessed one. An event spanning several days shows on its first day.

The words themselves, and where they show: tests/app.test.mjs › the privacy words: word for word, on Today, in Settings, once at You are set, and on the help page.

What these tests cannot prove, for the privacy words:

- **"Only your phone can open it" means it cannot be opened without the phone.** The key that opens the lock is in the phone's sign-in cookie. The phone sends that cookie with each request, and our server opens the lock then, for that one request, to read the calendar and mail and hand them back. So whoever runs the server could, by changing its code, copy a key while that person is using TruDaze. No test can rule that out; it is trust in whoever holds the server. What the tests do prove: the database alone, the server's secret alone, or both together without the phone, open nothing (A12), and the database refuses any key not sealed this way.
- **The live database has the migration applied.** `migrations/20261217000001_trudaze_privacy_words.sql` (address column cleared and refused, only the phone-held seal allowed, the waitlist closed to the public key) was applied by hand on 2026-12-17. The tests read the SQL; they do not reach production. Check: `select conname from pg_constraint where conname in ('trudaze_connections_no_address','trudaze_connections_phone_key_only');` returns both.
- **The old "Get it first" list keeps the addresses people left before 2026-12-17.** GD decided, 2026-12-18: "If they gave it to us once, let's hang on to them. I don't know why we would get rid of them." The form that collected them is gone and nobody new can be added (A12 test: the waitlist is closed); the rows in `trudaze_waitlist` stay, are never sold or shared, and are used only for the one email the day TruDaze opens. The pop-up's words are about what a person tells the app, which never reaches that list; for a person who left an address on the old home-page form, "nothing about you sits on our computers" does not cover that address. Help topic 4 says it plainly: "We keep the email address you left, only for that one email. It is the one thing about you we keep on our computers." The pop-up says it too, in A13 (GD, 2026-12-18: "Yes, add that privacy pop-up too.").
- **The road leaves ordinary traces outside TruDaze's own code.** Our host (Vercel) records each request to our server for a short time (the address it came from, the time, the page; never what the phone stores). Open-Meteo receives the town's map position for the weather (and, when a town is typed in setup, the typed words, to find it), and Microsoft knows its own account. What they keep is theirs.
- **A lost cookie means connecting again.** If the phone's cookie is gone (90 days unused, website data cleared), the sealed key can never be opened again and is deleted; the person signs in to Microsoft once more.

What these tests cannot prove, for the app:

- **Anyone can sign in with Microsoft; each person reaches only their own.** The session is a signed cookie on that person's own phone (HttpOnly). For everyone, the owner included, it carries a random id (not their address) and a random key; their sealed Microsoft key in the database opens only with that cookie key plus the server's secret, so neither the database alone nor the server's secret alone opens it, and nobody else's sign-in reaches it (tests/app.test.mjs › A7 …). The owner's old seal, which the server's secret opened alone, is retired (2026-12-17). What a test cannot rule out: the cookie travels to our server with each request, so whoever runs the server could, by changing its code, copy a key while that person is using TruDaze. That is trust in whoever holds the server, as for the private page. Nothing read from mail or calendar is stored or logged (tests/app.test.mjs › nothing read from mail or calendar is stored or logged on the server).
- **A person's key lasts while they use TruDaze.** Their cookie is renewed each time the Today screen loads and lapses after 90 days unused; signing out, "Delete everything", or 90 days unused deletes their sealed key (it could never be opened again without the cookie anyway).
- **Whether Microsoft lets someone connect is Microsoft's and their organization's.** A work or school account's organization can require an administrator to approve TruDaze first. The setup screens and the weather hold nothing private, so they open for anyone who has the app; they show only what was typed on that phone.
- **The browser test needs a browser.** tests/body-browser.test.mjs drives the real app in Chromium (Playwright) and records every request while marking spots, symptoms, a chip of his own (typed in the test), a rough day, History and the doctor page. Where Playwright is not installed (CI today) it is skipped and says so; the A5 test in tests/app.test.mjs still runs everywhere.
- **The body marks are on the phone, so they go where the phone goes.** They are in the browser's own storage for trudaze.com (localStorage `tdz-body`). Anyone who can open the phone can open them; clearing the browser's website data erases them too. The doctor page is printed or shown by him; nothing is sent.
- **Open-Meteo and Microsoft are outside services.** What they do with a request is theirs. The weather request carries a town's position (a phone position is rounded to about a kilometer first); Microsoft is reached only after he signs in.
