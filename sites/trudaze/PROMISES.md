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
A7. "Only you have access. Your email and calendar show only on the phone you signed in on." — proof: tests/app.test.mjs › A7 each person sees only their own calendar and mail, and two taps delete only their own; tests/app.test.mjs › anyone who signs in with Microsoft gets their own session, the owner signs in as before
A4. "TruDaze only reads. It cannot send, change or delete your email or calendar." — proof: tests/app.test.mjs › A4 Microsoft is asked for read-only permission and nothing can send
A5. "Your body marks stay on this phone. They are never sent anywhere." — proof: tests/app.test.mjs › A5 the body marks are kept on the phone and never go into a request; tests/app.test.mjs › A5 his own chip words never leave the phone; tests/body-browser.test.mjs › A5 in a real browser, marking the body sends nothing that carries a mark
A6. "This deletes every body mark and your own buttons kept on this phone, for good. It can't be undone, unless you saved a copy first (History, then Save a copy of my marks)." — proof: tests/app.test.mjs › A6 deleting the body history leaves nothing

What these tests cannot prove, for the app:

- **Anyone can sign in with Microsoft; each person reaches only their own.** The session is a signed cookie on that person's own phone (HttpOnly). For anyone but the owner it carries a random id (not their address) and a random key; their sealed Microsoft key in the database opens only with that cookie key plus the server's secret, so neither the database alone nor the server's secret alone opens it, and the owner's sign-in never reaches it (tests/app.test.mjs › A7 …). The owner (an address in `TRUDAZE_OWNER_EMAILS`) signs in and is sealed exactly as before, with the server's secret. What a test cannot rule out: the cookie travels to our server with each request, so whoever runs the server could, by changing its code, copy a key while that person is using TruDaze. That is trust in whoever holds the server, as for the private page. Nothing read from mail or calendar is stored or logged (tests/app.test.mjs › nothing read from mail or calendar is stored or logged on the server).
- **A person's key lasts while they use TruDaze.** Their cookie is renewed each time the Today screen loads and lapses after 90 days unused; signing out, "Delete everything", or 90 days unused deletes their sealed key (it could never be opened again without the cookie anyway).
- **Whether Microsoft lets someone connect is Microsoft's and their organization's.** A work or school account's organization can require an administrator to approve TruDaze first. The setup screens and the weather hold nothing private, so they open for anyone who has the app; they show only what was typed on that phone.
- **The browser test needs a browser.** tests/body-browser.test.mjs drives the real app in Chromium (Playwright) and records every request while marking spots, symptoms, a chip of his own (typed in the test), a rough day, History and the doctor page. Where Playwright is not installed (CI today) it is skipped and says so; the A5 test in tests/app.test.mjs still runs everywhere.
- **The body marks are on the phone, so they go where the phone goes.** They are in the browser's own storage for trudaze.com (localStorage `tdz-body`). Anyone who can open the phone can open them; clearing the browser's website data erases them too. The doctor page is printed or shown by him; nothing is sent.
- **Open-Meteo and Microsoft are outside services.** What they do with a request is theirs. The weather request carries a town's position (a phone position is rounded to about a kilometer first); Microsoft is reached only after he signs in.
