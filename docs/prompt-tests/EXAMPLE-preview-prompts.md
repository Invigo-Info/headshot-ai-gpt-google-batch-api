# Preview prompt manifest — EXAMPLE (swap in real inputs)

_Generated 2026-07-09T10:28:09.157Z by scripts/dump-preview-prompts.mjs._

## Inputs (every value fed into generation)
- **User / id:** EXAMPLE (swap in real inputs) — `4686c957-057a-434c-9571-EXAMPLE`
- **Gender / prompt folder:** female → `female`
- **Attire selected:** business-professional, smart-casual
- **Background selected:** office, studio
- **Hair choices:** color=auburn, type=wavy, length=shoulder-length
- **Hair injected into prompts:** `{"hair-color":["auburn"],"hair-type":["wavy"],"hair-length":["shoulder length"]}`
- **Reference selfies:** 3 (all attached to every image)
- **Provider (image model):** gemini
- **Eligible combos:** business-professional|office, business-professional|studio, smart-casual|office, smart-casual|studio
- **Total images:** 12 (target 12)

> Sequence below is the exact order the preview grid fills (jobs dequeued in index order). Each slot lists the PRIMARY prompt actually used, its fallbacks (used only if the primary is refused), and the full assembled instruction sent to the model.

## Slot 1 — business-professional|office#1
- **Combo:** business-professional · office
- **Variation used:** 001
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_office_001.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_office_002.json`, `professional_female_business-professional_office_003.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: dark navy bespoke wool tailored pantsuit over a crisp white silk blouse with a refined formal collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred luxury executive office with layered architectural depth — premium wood-and-glass paneling across near, mid, and far planes, soft natural daylight, refined luxury-executive-office tonal field
Lighting: natural daylight from a large window at camera-front-left, soft and diffused, with gentle bounce from the interior walls and floor filling the shadow side, natural catchlight in both eyes from the window, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory business-professional register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 2 — business-professional|studio#1
- **Combo:** business-professional · studio
- **Variation used:** 001
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_studio_001.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_studio_002.json`, `professional_female_business-professional_studio_003.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: dark navy bespoke wool tailored pantsuit over a crisp white silk blouse with a refined formal collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Soft Gradient Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible business-professional presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 3 — smart-casual|office#1
- **Combo:** smart-casual · office
- **Variation used:** 001
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_office_001.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_office_002.json`, `professional_female_smart-casual_office_003.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: navy V-neck knit sweater layered over a crisp light blue silk blouse, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred luxury executive office with layered architectural depth — premium wood-and-glass paneling across near, mid, and far planes, soft natural daylight, refined luxury-executive-office tonal field
Lighting: natural daylight from a large window at camera-front-left, soft and diffused, with gentle bounce from the interior walls and floor filling the shadow side, natural catchlight in both eyes from the window, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory smart-casual register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 4 — smart-casual|studio#1
- **Combo:** smart-casual · studio
- **Variation used:** 001
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_studio_001.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_studio_002.json`, `professional_female_smart-casual_studio_003.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: navy V-neck knit sweater layered over a crisp light blue silk blouse, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Soft Gradient Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible smart-casual presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 5 — business-professional|office#2
- **Combo:** business-professional · office
- **Variation used:** 002
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_office_002.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_office_003.json`, `professional_female_business-professional_office_004.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: charcoal pinstripe wool tailored pantsuit over a crisp white silk blouse with a refined stand collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred glass-walled conference room with a long polished table and pendant lights overhead rendered as warm gentle bokeh, refined recruiter-credible boardroom tonal field
Lighting: available interior light from overhead pendant fixtures combined with ambient daylight from nearby windows, soft and unforced with natural shadow falloff, natural catchlight in both eyes, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory business-professional register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 6 — business-professional|studio#2
- **Combo:** business-professional · studio
- **Variation used:** 002
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_studio_002.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_studio_003.json`, `professional_female_business-professional_studio_004.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: charcoal pinstripe wool tailored pantsuit over a crisp white silk blouse with a refined stand collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Light-to-Mid Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible business-professional presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 7 — smart-casual|office#2
- **Combo:** smart-casual · office
- **Variation used:** 002
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_office_002.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_office_003.json`, `professional_female_smart-casual_office_004.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: charcoal fine-knit cardigan over a crisp white silk camisole, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred glass-walled conference room with a long polished table and pendant lights overhead rendered as warm gentle bokeh, refined recruiter-credible boardroom tonal field
Lighting: available interior light from overhead pendant fixtures combined with ambient daylight from nearby windows, soft and unforced with natural shadow falloff, natural catchlight in both eyes, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory smart-casual register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 8 — smart-casual|studio#2
- **Combo:** smart-casual · studio
- **Variation used:** 002
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_studio_002.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_studio_003.json`, `professional_female_smart-casual_studio_004.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: charcoal fine-knit cardigan over a crisp white silk camisole, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Light-to-Mid Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible smart-casual presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 9 — business-professional|office#3
- **Combo:** business-professional · office
- **Variation used:** 003
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_office_003.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_office_004.json`, `professional_female_business-professional_office_005.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: dark navy worsted wool tailored pantsuit over a pale blue silk blouse with a refined formal collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred premium coworking office with authentic natural daylight from large windows, polished concrete floor and refined modern furniture in gentle bokeh, refined premium-coworking tonal field
Lighting: available natural daylight mixed with ambient ceiling light from the open office, soft and unforced with natural shadow falloff, natural catchlight in both eyes, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory business-professional register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 10 — business-professional|studio#3
- **Combo:** business-professional · studio
- **Variation used:** 003
- **Source file:** `public/assets/prompts/female/professional_female_business-professional_studio_003.json`
- **Fallbacks (if primary refused):** `professional_female_business-professional_studio_004.json`, `professional_female_business-professional_studio_005.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: dark navy worsted wool tailored pantsuit over a pale blue silk blouse with a refined formal collar, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Slate Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible business-professional presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, business-professional, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 11 — smart-casual|office#3
- **Combo:** smart-casual · office
- **Variation used:** 003
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_office_003.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_office_004.json`, `professional_female_smart-casual_office_005.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: slate blue fine-knit pullover with a refined boat-neck, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed half-body crop from the upper hip up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: a softly blurred premium coworking office with authentic natural daylight from large windows, polished concrete floor and refined modern furniture in gentle bokeh, refined premium-coworking tonal field
Lighting: available natural daylight mixed with ambient ceiling light from the open office, soft and unforced with natural shadow falloff, natural catchlight in both eyes, true on-location available-light look with no studio fill
Style: candid on-location professional photograph taken in a real working office, true directory smart-casual register showing genuine practice context, suitable for professional profile photo and corporate directory, photorealistic available-light photography style with no studio set look
Color Grade: neutral on-location professional palette with healthy true-to-life skin tones rendered universally across all ethnicities, balanced neutral white balance at 5500K, true-to-life accurate skin tones, natural highlight rolloff and natural texture preserved across glass and material surfaces
Composition: professional half-body crop from the upper hip up showing the subject naturally in the office context, eyes placed on the upper-third gridline, level horizon, shallow depth of field at f/2.8 with soft natural office background blur, hand-held on-location framing
Mood: professional, female, office, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 35mm f/1.8, f/2.8 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```

## Slot 12 — smart-casual|studio#3
- **Combo:** smart-casual · studio
- **Variation used:** 003
- **Source file:** `public/assets/prompts/female/professional_female_smart-casual_studio_003.json`
- **Fallbacks (if primary refused):** `professional_female_smart-casual_studio_004.json`, `professional_female_smart-casual_studio_005.json`

**Assembled prompt (strict tier — exact text sent):**
```text
Generate ONE photorealistic professional headshot of the exact person shown in the reference photo(s).
Preserve their identity precisely: same face shape, skin tone, eye shape and color, nose, lips, jawline, and any distinguishing features. Do not beautify or alter their identity.
HAIR — INTENTIONAL RESTYLE (overrides the reference photo): the person's hair MUST be shoulder length length, wavy texture, auburn color. The hair LENGTH must be shoulder length — this is critical. Even if the reference photo shows longer, shorter, or differently styled hair, restyle it to match exactly. Do NOT copy the hair length, texture, or colour from the reference photo.
Subject: The person from the uploaded reference photograph. Match the reference exactly for face shape, skin tone, eye shape, eye color, nose structure, lip shape, jawline, ears. Match the reference's approximate age within two years. Preserve every visible freckle, mole, birthmark, scar, and distinguishing feature from the reference. Render real skin with visible pores, natural laugh lines, and authentic photographic character.
Attire: slate blue fine-knit pullover with a refined boat-neck, refined fit and silhouette in a register suitable for professional profile editorial photography
Grooming: polished professional editorial finish over the reference look — flyaways smoothed, healthy real skin tone with subtle natural-glow recruiter-credible polish. All personal grooming and styling visible in the reference preserved exactly as shown.
Hair Color: auburn
Hair Type: wavy
Hair Length: shoulder length
Pose: body angled 20 degrees camera-right with the front shoulder dropped lower than the back shoulder in a lengthened-neck graceful posture, chin pushed slightly forward and angled marginally down to extend the jawline (Hurley turtle technique), upper body leaning approximately one inch toward the lens for face-neck separation and active-listening read, weight shifted onto the back foot in a relaxed natural stance, refined warm closed-mouth slight smile carrying directory-credible approachability, alive direct eye contact through slightly narrowed lower eyelids (Hurley squinch) for confident no-tension read, a 7 degree natural head tilt toward the brighter raised shoulder, framed bust-crop from the upper chest up, eye-level camera
Expression: refined warm closed-mouth slight smile carrying directory-credible approachability in a recruiter-scan-credible register, eyes warmly engaged with refined sustained eye contact, the read of a credible professional — refined, considered, trustworthy
Location: professional photography studio with a Slate Grey seamless studio backdrop
Lighting: soft directional natural light from camera-front-left at 45 degrees above eye level with refined directory-credible studio rendering, gentle ambient bounce fill at 2.5 to 1 ratio with the key, subtle separation rim defining the shoulder line, soft natural catchlight reflecting in both eyes, refined recruiter-credible studio exposure
Style: professional directory-credible studio editorial register, refined recruiter-scan-credible smart-casual presentation suitable for professional profile photo and corporate directory, photorealistic true-to-life modern-corporate photography style
Color Grade: refined neutral directory-credible palette with healthy true-to-life skin tones rendered universally across all ethnicities, neutral white balance at 5500K, true-to-life accurate skin tones, controlled highlight rolloff, refined recruiter-credible color signature
Composition: professional tight bust crop from the upper chest up balancing refined recruiter-credible silhouette with face presence, refined professional framing with eyes placed on the upper-third gridline, level horizon, shallow controlled depth of field at f/2.2, soft seamless backdrop separation, face fills 60 to 70 percent of frame for circle-crop preview
Mood: professional, female, studio, smart-casual, credible, trustworthy, authentic
Quality: ultra high resolution, professional editorial quality, tack-sharp focus on both eyes carrying refined recruiter-credible presence and authentic professional character, hyperrealistic clarity throughout, natural untouched skin with visible pores and authentic character preserved across all skin tones, photorealistic true-to-life recruiter-credible photography style, polished look
Aspect Ratio: 4:5
Camera: Canon EOS R5, 85mm f/1.4, f/2.2 — both eyes tack sharp with natural background falloff and true-to-life tonal rendering
Framing: 4:5 vertical head-and-shoulders portrait. Show the ENTIRE head — the full hair and the top of the head must be visible with comfortable empty headroom (margin) above the hair. Do NOT crop or cut off the top of the head, the forehead, or the hair. Center the face in the upper-middle of the frame and include the shoulders and upper chest. Keep the whole head well within the borders.
HAIR PRECEDENCE: Ignore any instruction above to match, preserve, or retain the hair, hairstyle, or hair styling from the reference photo. The HAIR — INTENTIONAL RESTYLE directive is final: the hair length, type, and colour must be exactly as specified there, not copied from the reference.
Output only the final photograph. No text, captions, watermark, logo, or border.
```
