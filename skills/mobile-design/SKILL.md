---
name: mobile-design
description: Design a phone app that belongs on iPhone and Android. For each part of a screen, decide whether to use the platform's own component as it is, brand it, put your content inside it, or make a custom one. Use for /mobile-design, designing or reviewing iOS or Android screens, turning a web app into a phone app, or "should this be native or custom".
---

# Mobile design

Make the app feel at home on the phone, and like itself where that matters. Apple's designers put it as "familiar where it matters, but bespoke where needed" ([Communicate your brand identity on iOS](https://developer.apple.com/videos/play/wwdc2026/251/)). This skill is how you decide which is which.

This skill ships in Blitz. It does not install into an app.

`/prototype` explores directions and narrows them. This skill decides what each direction is made of. Neither applies to a website: browser defaults, such as scroll bars and form controls, are often worth replacing.

## When

- `/mobile-design` or `/mobile-design <screen, flow, or app>`.
- Any iOS or Android design, before you draw it.
- A web app is becoming a phone app. Bring its jobs, words, and brand. Do not bring its components.

## 1. Know what the platform has

Look it up each time. Both platforms change every year, so memory is out of date.

- **iPhone:** the components in the [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/components), and the current UI kit in [Apple Design Resources](https://developer.apple.com/design/resources/).
- **Android:** [Material components](https://developer.android.com/design/ui/mobile/guides/components/material-overview), and the current Material kit.
- **System surfaces, on both:** notifications, widgets, live progress, sharing, sign-in, fingerprint and face unlock, payments. People forget these because they sit outside the app.

Then look at two or three respected apps that do the same job. Note which parts they left native and which they made their own.

## 2. Split each screen into two layers

- **Controls:** how people get around and act. Bars, tabs, buttons, menus, sheets, pickers, alerts, text fields. People already know these from every other app. On iPhone this is the layer that gets Liquid Glass.
- **Content:** what only this product can show. Its charts, cards, stories, pictures, and words. Most of the brand belongs here.

## 3. Choose a level for each part

Go down the list and stop at the first level that does the job well.

1. **Native as it is.** The platform's part, unchanged. For routine jobs: going back, choosing a date, confirming, sharing, settings.
2. **Native, with the brand.** The same part with your accent color, icons, or headline font. Its size, place, and behavior stay standard. For controls people see often.
3. **Native frame, your content.** A standard sheet, list, bar, or widget holding something you designed. Most product screens land here.
4. **Custom.** Your own part.

Having a native part does not settle it, and lacking one does not either. Go custom when both are true:

- **The native part falls short of the job.** You can say what it can't show or do, using the product's real content.
- **It is worth the upkeep.** It carries a moment people open the app for, or shows something no other app has. A custom part has to earn its own dark mode, large text, screen reader support, touch feedback, and a fix after each system update, on both platforms.

"It looks more like us" is a reason for level 2 or 3, not for level 4.

If the need is real but not worth the upkeep, use the nearest native part and simplify the idea to fit it.

## 4. Keep custom parts at home

A custom part still follows the phone's habits:

- Standard gestures do what they do everywhere else.
- It sits where people expect that kind of thing, with tap targets of at least 44 points on iPhone and 48 dp on Android.
- Text grows with the person's setting. Dark mode, reduced motion, and reduced transparency work.
- On iPhone, use glass on a custom control rarely, never on content, and never glass on glass.

## 5. Decide for each platform

The jobs, words, content, and brand are shared. The controls are not. Pick the iPhone part and the Android part separately, and let them differ: navigation, back, sheets, menus, switches, and share icons all do.

## Write it down

Make this table before drawing. It is what the design is built from.

| Part | Its job | iPhone | Android | Level | Why |
| --- | --- | --- | --- | --- | --- |

Each level 4 row says what the native part couldn't do.

## Check it

1. Put each screen next to a real app on the same platform. Name anything that looks like a website, and fix it.
2. Hide the content layer. The controls that are left should look like they came with the phone.
3. Hide the controls. What is left should be recognizable as this product.
4. If you drew the native parts by hand, say so. A picture of a control is not the control. Real behavior is confirmed only in a simulator or on a phone.

## Keep it cheap

- One agent does this. Do not start others.
- Look up the components the screen needs, not the whole catalog.
- Study at most three apps.

## Do not

- Reuse a website's buttons, fields, or menus at a larger size.
- Copy the iPhone design to Android, or the other way round.
- Call something native because it has blur and round corners.
- Restyle a routine control to show the brand.
- Avoid a custom part that would make the app's main moment better.

## Sources

- Apple: [Branding](https://developer.apple.com/design/human-interface-guidelines/branding) and [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass).
- Google: [Custom design systems in Compose](https://developer.android.com/develop/ui/compose/designsystems/custom).
- Firefox: [Mobile design philosophy](https://acorn.firefox.com/latest/mobile/patterns/mobile-design-philosophy-t2tZyjlG), a product team's own test for when to go custom.
