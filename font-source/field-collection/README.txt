VEILRADIO / FIELD TYPE COLLECTION
2026 • Typeface studies 02, 04, 05

05 — Veilradio Field Index
     Early-web scientific classification. The same Nimbus Sans letterforms
     from the original specimen board, with compressed vertical proportions
     and lightly tightened spacing. The blue color and underline are styling.

02 — Veilradio Vellum Italic
     Botanical taxonomy. The main "in situ." lettering from the specimen board,
     derived from Nimbus Roman Italic with its taller, slightly wider proportions.

04 — Veilradio Lumen
     A wide optical display, using the AquaCell outlines from the original board.
     All three fonts are actual installable OpenType/CFF outline fonts.
     Lumen's glow and scanlines are separate visual effects, not baked into the
     font. This makes it possible to select any glow color, intensity, or motion
     without replacing the OTF.

USAGE
 • Copy the three .otf files into the app's assets folder.
 • For web/WebView UIs, use veilradio-fonts.css with the OTF files alongside it:
   <span class="veil-fieldindex">field.index</span>
   <span class="veil-vellum">Iris pallida</span>
   <span class="veil-lumen lumen-lit">LUMEN</span>
 • Optional LUMEN classes: lumen-solid (no scanlines), lumen-breathing (pulse).
   Set --lumen-intensity, --lumen-ink, --lumen-halo and --scan-period in CSS.
 • Native Android: load the OTF as a typeface, draw luminous text + blur/halo,
   and apply a periodic scanline mask to the text layer.
 • Veilradio-Live-Font-Preview.html is a standalone offline browser specimen
   with embedded fonts, editable samples, glow intensity and scanline/pulse
   controls. The HTML and JavaScript were checked, but live browser rendering
   could not be tested in this environment.
 • PNG specimen uses the real OTF outlines, with LUMEN's light and scanlines
   rendered as a visual simulation.
 • These fonts cover the original source font character maps, including Latin
   accented letters, punctuation, and digits. Use the app's normal fallback
   fonts for scripts not covered (e.g. CJK).

SOURCE & LICENSE
 Field Index and Vellum derive from URW Nimbus Sans and Roman, respectively,
 under AGPL-3 with Font exception. Lumen derives from AquaCell (Liberation
 derivative) under SIL OFL 1.1. See licenses/ and source/ for original fonts,
 build source and complete notices. The modified fonts retain their underlying
 license. Keep the licenses with redistributed font files. 
 Build: python source/build-fonts.py (requires Python and fonttools).
