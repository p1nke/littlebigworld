# Parent alarm: what is possible, and what is right

Checked 29 December 2026. **† = from memory or a page title only; check it before relying on it.** Not legal advice.

## Verdict

An alarm for leaving the area can be built for free, but only as an Android app on the child's phone: a web page stops hearing the location once it is hidden. Two things argue against a store app: Google is closing the technical route we would need, and nobody has shown that following a child makes them safer. So use the map now to agree on limits together, and try an alarm only as a small family test that the child starts.

## The routes

| | Cost | Can | Cannot | Effort | Risk |
|---|---|---|---|---|---|
| **A. Our shape in a free tool** ([Traccar](https://github.com/traccar/traccar)) | €0, plus a computer that is always on | Free shapes, live position, phone alarms | Load our shape with a button. Needs a small script | Family: an evening. Us: small | Keeps positions on a server. Alarms on the first stray GPS point |
| **B. Small open Android app for one family** | €0 | Our exact shape, checked on the child's phone, sealed alarm to the parent | Child's iPhone. Promise delivery | Medium | Silent failure, battery savers, upkeep |
| **C. Store apps for everyone** | $25 once† and $99 a year† | Reach everybody | Use our shape freely in the background | Large, and it never ends | Store reviews, children's data at scale, stalking misuse |
| **D. No tracking** | €0 | A map to draw limits on, walk and print together | Tell anyone anything when limits are crossed | Small | Parents who want an alarm get one elsewhere |

**Recommendation: D now.** It uses what is really ours (the map), collects nothing, and works on every phone. If you still want the alarm, do B as a test with your own family, once the GPS simulation says false alarms are rare enough.

**Strongest argument against this:** some parents will not let a child out without an alarm. For that child an imperfect alarm could mean more freedom. We found no study that settles this.

## What phones allow

**Web page.** The standard gives position updates only to [pages that are visible](https://www.w3.org/TR/geolocation/), on Android and iPhone alike. Receiving alarms does work: Android browsers support push, and iPhones do from iOS 16.4 if the page is [saved to the Home Screen](https://github.com/mdn/browser-compat-data/blob/main/api/PushManager.json). So the parent's side can be a web page. The child's side cannot.

**Android app.**
- The built-in area alarm knows [circles only](https://developer.android.com/develop/sensors-and-location/location/geofencing): 100 per app, at least 100 to 150 m in radius. It usually reacts within 2 to 3 minutes, but can take 6 if the phone has lain still.
- Our shape therefore needs an app that keeps reading GPS, with a notice that stays visible. If the child taps "start walk", it can do without the "all the time" location permission; [SafeSteps](https://github.com/RorriMaesu/SafeSteps) asks for no such permission.
- Some brands kill background apps; [Samsung, Xiaomi and OnePlus](https://dontkillmyapp.com/) are among the worst. Samsung has promised to improve from One UI 6.

**Installing outside the store.** Google's [new rules](https://developer.android.com/developer-verification/guides) (page dated 30 November 2026) began in four countries on 30 September 2026 and go worldwide in 2027. A [news headline](https://www.heise.de/en/news/Starting-January-2027-Google-expands-Android-developer-verification-worldwide-11534186.html) says January†; we found no date for Finland. Three ways stay open to a family:
- a limited account: no identity check, up to 50 devices, by invitation. Reportedly free; the page names no price
- the "advanced flow" for unregistered apps, with deliberate delays
- a cable and ADB, unchanged.

**Google Play.** An app that watches a person must be [made only for parents or employers](https://support.google.com/googleplay/android-developer/answer/9888380). It must show a permanent notice and its own clear icon, say so in the listing, never hide, and carry a [declared flag](https://support.google.com/googleplay/android-developer/answer/12955211). From **27 January 2027**, area alarms are [no longer an accepted reason](https://support.google.com/googleplay/android-developer/answer/16965181) to keep an app running; Google points to the circles above. Location sharing started by the user is still accepted, so a store version would hang on the reviewer. New personal accounts must first run a [test with 12 people for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465)†.

**iPhone app.** Still circles and Bluetooth beacons only. We read the developer headers up to [iOS 27.3](https://github.com/xybp888/iOS-SDKs): a polygon type exists inside, but is not open to apps. At most [20 areas](https://github.com/owntracks/booklet/blob/master/docs/features/waypoints.md). Without paying, an app [stops after 7 days](https://developer.apple.com/support/compare-memberships/).

## Sending the alarm without a server

**Sealed Web Push straight from the child's phone: allowed as far as we can see, and practical for a test.** Under the standard, [knowing the address is the permission to send](https://www.rfc-editor.org/rfc/rfc8030), optionally tied to [a signing key](https://www.rfc-editor.org/rfc/rfc8292). Contents are [sealed from the push company](https://www.rfc-editor.org/rfc/rfc8291). Apple says [no paid membership is needed](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md). Its guide assumes a server sends; we found no rule against a phone doing it.

What to handle:
- The push company still sees when messages pass, and from which network address.
- The address can expire. The child's phone gets an error, the parent hears nothing, and they must pair again.
- "Accepted" does not mean "seen". The child's screen must say whether it went out.
- On iPhone every message must show a notice, or Apple withdraws permission.
- The pairing code holds the sending key: treat it like a house key.

| Other ways | Cost | Who can read it | Catch |
|---|---|---|---|
| Firebase messaging | Free† | Google, unless we seal it | Normally needs a trusted sender, so a server of ours† |
| [ntfy](https://docs.ntfy.sh/publish/#limitations) | Free, 250 messages a day | Its operator, unless sealed | Its author calls the iPhone app bare and a bit buggy |
| Matrix | Free accounts exist† | Nobody, if encrypted† | Accounts for everyone, heavy for one alarm |
| SMS | Per your phone plan | Operators | Works without data. Best backup |
| Traccar | Free on your own server | You, and traccar.org if you use its push service | See route A |

## What exists already

| Tool | Shape | Price | Who sees the data |
|---|---|---|---|
| [Family Link](https://support.google.com/families/answer/15934834) | Alerts at saved places, circles† | Free | Google |
| Apple Find My, Check In | Circle†; Check In follows one trip† | Free | Apple says Check In is sealed† |
| Life360 | Circle† | Free and paid† | The company; past criticism for selling data† |
| Xplora and similar watches | Circle† | Watch plus subscription† | Maker and operator |
| [OwnTracks](https://github.com/owntracks/booklet/blob/master/docs/features/waypoints.md) | Circle | Free | Your own server |
| [Home Assistant](https://www.home-assistant.io/integrations/zone/) | Circle | Free, own computer | You |
| [Traccar](https://github.com/traccar/traccar) | **Free shape** | Free, own server | You |
| [SafeSteps](https://github.com/RorriMaesu/SafeSteps) | **Free shape, drawn by hand** | Free, MIT licence | Sealed before storage at Google, by its own account |

Finnish operators: not checked. An [Elisa guide](https://elisa.fi/ideat/lapsen-paikantaminen) from 2017 points to phone makers' tools and watches.

**SafeSteps is close to what you asked for.** One parent phone, one child phone, a walk the child starts, a spoken warning to the child near the line, and an alarm if they leave. We read its description and parts of its code; we did not run it. It is young (version 0.5) and rests on its author's Firebase account. It ignores road speeds, and we saw no way to import a shape.

**Is our idea new?** We found no product that draws the area from fast roads by itself. But that rests on one search, and there is a US patent titled [Neighborhood aware geofence generation](https://patents.google.com/patent/US11847603B2/en) that we could not open. Read it before claiming novelty.

**Our shape in Traccar:** its database holds [4,096 characters](https://github.com/traccar/traccar/blob/master/schema/changelog-4.0-clean.xml) per area. For our four demo homes the raw outline takes 7,600 to 24,800. Simplified to within 10 m, all four fit (800 to 3,100). Its upload button takes only GPX tracks, so a script must add the area (latitude first).

## Law and children's rights

- **Within a family**, data law does not apply to purely private use ([GDPR, recital 18](https://eur-lex.europa.eu/eli/reg/2016/679/oj)†). It does apply to whoever provides the service. Holding no data keeps us furthest from that.
- **Finland:** consent is needed to process location data. A guardian decides for a child under 15; [from 15 the young person decides](https://www.minilex.fi/q/yli-15-vuotiaan-sijainnin-paikantaminen) (a legal advice site, so check the Act itself). For online services the age is 13†.
- **UK Children's Code:** a child of any age needs [an obvious sign](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/11-parental-controls/) whenever they are being followed. Location sharing should be off by default†.
- **UN children's rights committee:** watching children should not be [routine or done without their knowledge](https://digitallibrary.un.org/record/3906061/files/CRC_C_GC_25-EN.pdf), and should shrink as they grow (paragraphs 75 and 76). It warns that sharing location can expose a child to an abuser (88).
- **Stalking:** Google Play bans following a partner, even with their agreement. Outside the store only our design protects people: a permanent notice, no hidden mode, pairing with both phones in hand.

## What research says

- The [main study we found](https://scholars.duke.edu/publication/1571716) (729 teenagers, 2023): about half were tracked. Tracking went with somewhat more problem behaviour and drinking, but not in every check, and nobody can say which causes which.
- A [2025 UK report](https://www.nuffieldfoundation.org/wp-content/uploads/2025/11/The-monitored-generation.pdf) by VoiceBox and Parent Zone says young people often feel tracking as broken trust, and favours agreed, two-way sharing. It sees real use for children with serious illness.
- We found **no** evidence of fewer accidents, and nothing on young children walking alone.

## Rules for any version

1. The child knows, sees a sign the whole time, and starts the walk themselves.
2. No hidden mode, no disguised icon, no remote switch-on.
3. **Tell the child first**, kindly ("this is the edge we agreed"), and the parent only if they stay outside.
4. Nothing is sent while the child is inside. No live map by default; one position goes with an alarm.
5. No history on any phone or server.
6. Nothing readable by us or anyone in between.
7. Pausing is one tap. The parent sees "paused", not a warning.
8. "No signal" is shown as unknown, never as fine and never as danger.
9. Never call it protection or say "safe". An alarm arrives after the road is crossed.
10. It ends by itself after each walk. From 15, only with the young person's own yes.

**"Trackable"**, as you asked, conflicts with rules 4 and 5. Our suggestion: the child can share a position, and the parent can ask for one, which the child sees.

## Only you can decide

1. Is D enough for now, or do you want the family test (B)?
2. Alarm only, or live position too?
3. If B: add our shape to SafeSteps (faster, but uses its Google storage unless changed), or build our own with sealed Web Push?
4. Which phones do the child and both parents have? A child's iPhone rules B out.
5. How many false alarms a week would you accept before switching it off?
6. Has the child been asked?
