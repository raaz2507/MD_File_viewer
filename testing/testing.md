---
title: "Markdown Viewer Feature Test Suite"
author: "Raj"
date: "2026-12-22"
tags: ["testing", "markdown", "viewer", "mermaid", "latex"]
version: "1.0"
---

# Markdown Viewer Comprehensive Test Suite

Yeh file tumhare custom Markdown Viewer ke saare **core aur advanced features** ko test karne ke liye banayi gayi hai। Neeche diye gaye har section ko check karo aur dekho ki kya properly render ho raha hai।

## 1. Typography & Basic Formatting

Yeh normal paragraph hai jo *italic*, **bold**, ***bold-italic***, ~~strikethrough~~, aur `inline code` ko test karta hai। Iske alawa yahan ek [External Link](https://example.com) aur ek Footnote reference[^1] bhi hai।

> **Blockquote Test:** "Achha software wahi hai jo developer aur reader dono ki zindagi aasan banaye।"
> — *Nested quote test ke saath*
>> Yeh nested blockquote hai।

### Horizontal Rule Test
---

## 2. Smart Code Blocks (Syntax Highlighting + Copy Button)

Check karo ki language badge, line numbers, aur one-click copy button aa raha hai ya nahi:

```javascript
// JavaScript Test: Async Fetch & Error Handling
async function loadMarkdown(filePath) {
  try {
    const response = await fetch(filePath);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    return await response.text();
  } catch (err) {
    console.error("File load fail hui:", err);
  }
}
```

```python
# Python Test: Quick Matrix Comprehension
def transpose(matrix):
    return [[row[i] for row in matrix] for i in range(len(matrix[0]))]

print(transpose([[1, 2, 3], [4, 5, 6]]))
```

## 3. Math Formulas (LaTeX / KaTeX Test)

* **Inline Math:** Einstein's equation is $E = mc^2$ and time complexity is $O(n \log n)$।
* **Block Math (Quadratic Formula):**

$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$

* **Summation & Matrix Test:**

$$\sum_{i=1}^{n} i = \frac{n(n+1)}{2} \quad , \quad A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}$$

## 4. Tables & Alignment Test

Check karo ki borders, cell padding, aur text alignment (Left / Center / Right) theek dikh raha hai ya nahi:

| Feature Name | Priority | Status | Print Support |
| :--- | :---: | :---: | ---: |
| YAML Frontmatter Card | Medium | Pending | Optional |
| LaTeX Math Rendering | High | Done | Yes |
| Mermaid Live Edit | High | Done | Yes |
| Smart Page Break (A4) | High | Testing | Mandatory |
| Lightbox Image Zoom | Medium | Pending | No |

## 5. Interactive Task Lists (Checkboxes)

Preview mode mein in checkboxes par click karke dekho ki file update hoti hai ya nahi:

- [x] Basic Markdown rendering setup
- [x] LaTeX / KaTeX equations support
- [x] Mermaid diagram rendering & editing
- [ ] Floating Table of Contents (Outline Sidebar)
- [ ] GitHub-style Callouts (`[!NOTE]`, `[!WARNING]`)
- [ ] Image Lightbox (Click-to-Zoom & Pan)
- [ ] Smart Print CSS (`break-inside: avoid`)

## 6. GitHub / Obsidian Style Callouts (Admonitions)

> [!NOTE]
> Yeh ek **NOTE** callout hai। Agar yeh colored box aur icon ke saath dikh raha hai, toh Admonition parser kaam kar raha hai।

> [!TIP]
> Print karte waqt hamesha `break-inside: avoid;` ka use karo taaki diagrams aadhe na katein।

> [!WARNING]
> Dhyan rahe, raw HTML tags mein XSS protection (HTML sanitization) zaroor laga hona chahiye।

> [!IMPORTANT]
> Badi `.md` files ke liye Scroll-spy wala Outline Sidebar reading experience ko kaafi smooth banata hai।

## 7. Mermaid Diagrams (Flowchart & Sequence Test)

Apne viewer mein dono ko render aur edit karke test karo:

### A. Flowchart Diagram
```mermaid
flowchart TD
    A[User opens .md file] --> B{Parser Check}
    B -->|Contains Math| C[Render KaTeX]
    B -->|Contains Mermaid| D[Render SVG + Edit Mode]
    B -->|Standard Text| E[Render HTML]
    C --> F[Final Preview / A4 Print]
    D --> F
    E --> F
```

### B. Sequence Diagram
```mermaid
sequenceDiagram
    participant U as User
    participant V as MD Viewer
    participant P as Print Engine
    U->>V: Click "Export A4 PDF"
    V->>P: Apply Print CSS Theme
    P->>P: Avoid Page-Break inside Tables/Diagrams
    P-->>U: Clean A4 Output Ready
```

## 8. Images & Broken Link Handling

1. **Web Image Test:**
   ![Sample Placeholder](https://picsum.photos/600/200)

2. **Broken Local Image Test (Check karo ki clean warning box dikhta hai ya nahi):**
   ![Missing Local Diagram](./images/does_not_exist_test.png)

## 9. Raw HTML & Collapsible Section (`<details>`)

<details>
<summary><b>Click to expand (Collapsible Content Test)</b></summary>

Agar yeh text click karne par open/close ho raha hai, toh tumhara viewer embedded HTML `<details>` tag ko properly support karta hai!

</details>

<div align="center">
  <p><em>Yeh centered HTML text test hai।</em></p>
</div>

## 10. Manual Page-Break Test (A4 Print Check)

<!-- pagebreak -->
<div class="page-break" style="page-break-after: always;"></div>

### Page 2 Content Test
Agar tum ise **A4 Print / PDF Preview** mein kholte ho, toh yeh heading **naye page** se start honi chahiye। Iske neeche ke footnote aur TOC anchor links bhi check kar lena।

---

[^1]: Yeh ek sample footnote hai। Check karo ki upar `[1]` par click karne se cursor neeche yahan jump karta hai ya nahi।

## 11. Edge Cases, Stress Tests & Security Check

### A. Currency Dollar-Sign Collision & Aligned Math Test
* **Currency Trap:** Is kit ki keemat $5 se $10 ke beech hai (yeh normal text rehna chahiye, *math formula* nahi banna chahiye)।
* **Multi-line Aligned Math:**

$$
\begin{aligned}
T(n) &= 2T\left(\frac{n}{2}\right) + n \\
     &= O(n \log n)
\end{aligned}
$$

* **Broken Math Test (Error Handling Check):** $\frac{1}{0 + $

### B. Devanagari (Hindi), Mixed Script & Emoji Test
Yeh check karta hai ki स्क्रीन और **A4 PDF Export** dono mein संयुक्त अक्षर aur emojis sahi render hote hain ya nahi:
> विज्ञान, प्रौद्योगिकी, क्षेत्रफल, ज्ञान, और अर्द्ध-विराम के साथ **मोटा (Bold) टेक्स्ट** 🚀 ✅ ⚠️

### C. Nested Lists & Keyboard/Sub-Sup Tags
1. Step One: File open karo (`<kbd>Ctrl</kbd> + <kbd>O</kbd>`)
   * Sub-item A: Chemical formula H<sub>2</sub>O aur X<sup>2</sup> check karo
     - [x] Nested checked task
     - [ ] Nested unchecked task
2. Step Two: ==Highlighted Text== check karo (agar supported hai)

### D. Internal Links & Duplicate Heading Slug Test
* [Jump back to Section 3 (Math)](#3-math-formulas-latex--katex-test)
* [Open Relative File Test](./README.md)

#### Duplicate Title
Pehla section (expected slug: `#duplicate-title`).

#### Duplicate Title
Doosra section (expected slug: `#duplicate-title-1` — TOC sidebar mein click karke check karo ki sahi jagah jump karta hai ya nahi).

### E. Wide Table Overflow Test (Android & A4 Print)
| Col 1 | Col 2 | Col 3 | Col 4 | Col 5 | Col 6 | Col 7 | Col 8 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Data A1 | Long description text inside cell to test wrapping | 12345 | Status: Active | 2026-12-22 | Tag-Alpha | Medium Priority | Remarks go here |
| Data B1 | Another wide row check for horizontal scroll | 67890 | Status: Pending | 2026-12-23 | Tag-Beta | High Priority | Should not clip in print |

### F. Mermaid ER Diagram & Broken Syntax Test

```mermaid
erDiagram
    DOCUMENT ||--o{ SECTION : contains
    SECTION ||--o{ DIAGRAM : embeds
    DOCUMENT {
        string title
        string author
        date updated_at
    }
    DIAGRAM {
        string type
        string raw_code
    }
```

**Broken Mermaid Syntax (App crash nahi hona chahiye, error card dikhna chahiye):**
```mermaid
flowchart TD
    A[Start] ---> %%% BROKEN_SYNTAX %%%
```

### G. Harmless XSS Sanitization Test (Security Check)
Neeche kuch execute nahi hona chahiye (koi alert box nahi aana chahiye):

<img src="x" onerror="console.log('XSS_CHECK_FAILED')" alt="XSS Sanitize Test" />
<script>console.log('SCRIPT_TAG_NOT_SANITIZED');</script>

### H. Offline Reliable SVG Image Test (No Internet Needed)
![Offline Inline SVG](data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22320%22%20height%3D%2280%22%3E%3Crect%20width%3D%22320%22%20height%3D%2280%22%20rx%3D%228%22%20fill%3D%22%232563eb%22%2F%3E%3Ctext%20x%3D%2250%25%22%20y%3D%2255%25%22%20dominant-baseline%3D%22middle%22%20text-anchor%3D%22middle%22%20fill%3D%22white%22%20font-size%3D%2218%22%20font-family%3D%22sans-serif%22%3EOffline%20SVG%20Loaded%21%3C%2Ftext%3E%3C%2Fsvg%3E)




## 12. Visual Media & Image Stress-Test Suite (6 Images)

Is section mein 6 alag-alag tarah ki images hain jo tumhare Markdown Viewer ki **rendering, CSS layout, Dark/Light mode, performance, aur A4 Print** capabilities ko stress-test karti hain।

---

### 1. Wide Calibration Card (16:9 Aspect Ratio)
**Kya test karta hai:**
* **Responsive Scaling & Clipping:** Chaaron corners par `TL`, `TR`, `BL`, `BR` markers aur patli border line check karti hai ki mobile screen (Android), narrow window, ya A4 print margins mein image kahin se cut/crop toh nahi ho rahi।
* **Color & Contrast Accuracy:** Bottom par color blocks aur grayscale gradient bar Light/Dark mode aur PDF export mein contrast dikhati hain।
* **Lightbox Zoom & Pan:** Center grid aur diagram details zoom karke check karne ke liye।

![Wide Calibration Card](./images/01_calibration_16x9.png)

---

### 2. Transparent Background Graphic (PNG with Alpha)
**Kya test karta hai:**
* **Alpha Transparency:** Check karta hai ki viewer transparent background ko cleanly render karta hai ya uske peeche ajeeb sa solid white/black box bana deta hai।
* **Theme Compatibility:** Dark Mode aur Light Mode switch karke dekho ki edges crisp dikh rahe hain ya unreadable ho rahe hain।

![Transparent Logo Badge](./images/02_transparent_logo.png)

---

### 3. Tall Portrait Image (9:16 — A4 Print Check)
**Kya test karta hai:**
* **A4 Page-Break & Fit:** Lambi vertical image A4 PDF export mein ek single page ke andar properly fit hoti hai ya `MIDDLE` line se do pages par kat jaati hai (`break-inside: avoid;` aur `max-height` CSS check)।
* **Vertical Margin Alignment:** `TOP` aur `BOTTOM` bars se pata chalega ki print margins mein kuch clip toh nahi ho raha।

![Tall A4 Print Test](./images/03_tall_a4_print.jpg)

---

### 4. Heavy High-Res Image (2K Resolution)
**Kya test karta hai:**
* **Scroll & Memory Performance:** Badi file Android WebView aur Windows desktop par smoothly scroll hoti hai ya lag/flicker karti hai।
* **Anti-Aliasing & Sharpness:** Fine concentric radial lines aur microchip traces Zoom karne par clean dikhti hain ya pixelated/blurry ho jaati hain (साथ ही प्रिंट के दौरान डॉक्यूमेंट का साइज़ कितना बढ़ता है)।

![2K High-Res Stress Test](./images/04_highres_2k.webp)

---

### 5. Tiny Inline Icon (32×32 ya 64×64 PNG)
**Kya test karta hai:**
* **Global CSS Stretch Bug:** Bahut se viewers mein `img { width: 100%; }` laga hota hai, jisse chhote icons poori screen jitne kheench jaate hain। Yeh test karta hai ki inline icon text ki height ke saath natural size mein baithta hai ya toot jata hai।

Build Status: ![Inline OK Icon](./images/05_tiny_inline_icon.png) Passing — *(Yahan icon text ke beech chhota dikhna chahiye, poori line mein phaila hua nahi!)*

---

### 6. Animated GIF (Looping Animation)
**Kya test karta hai:**
* **Animation Playback:** Preview mode mein GIF smoothly loop ho raha hai ya static image bankar atak raha hai।
* **A4 PDF First-Frame Print:** Print Preview (`Ctrl + P`) mein blank box ki jagah GIF ka pehla frame crisp aur clean print hota hai ya nahi।

![Animated GIF Test](./images/06_animated_test.gif)

---

### Bonus Path Edge-Case (Spaces in Filename)
**Kya test karta hai:** Local path mein spaces hone par (`%20` encoding) parser image load kar pata hai ya toot jata hai:

![Space Path Test](./images/test%20card%20(1).png)



### SVG Vector & Edge-Case Tests

1. **Inline SVG (No fixed width/height — only `viewBox`):**
<svg viewBox="0 0 220 70" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="SVG ViewBox Test">
  <rect x="2" y="2" width="216" height="66" rx="10" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6,4" />
  <circle cx="35" cy="35" r="16" fill="#0ea5e9" />
  <text x="65" y="40" font-family="sans-serif" font-size="14" fill="currentColor">Vector + currentColor OK</text>
</svg>

2. **External Local SVG File:**
![Local Vector Test](./images/sample_vector.svg)



---

## 13. Newly Added Viewer Features Test Suite

### A. Emoji Shortcodes Test (Offline)
Yeh shortcodes bina internet ke emoji mein convert hone chahiye (code block ke andar nahi, sirf normal text mein):
* Launch & Status: :rocket: :white_check_mark: :warning: :x: :sparkles: :fire:
* Notes & Tools: :bulb: :memo: :bug: :wrench: :gear: :book: :link: :pin: :clock:
* Code Block Guard (`:rocket:` yahan literal rehna chahiye):
```text
Emoji inside code block should stay literal: :rocket: :warning: :fire:
```

### B. In-Document Find (`Ctrl + F`) & Reading Stats Pill
1. Quick Toolbar ke **Find** box mein `Mermaid` ya `Test` type karo (ya `Ctrl + F` dabao) — match counter (`1/N`), `↑` / `↓` navigation, aur `Aa` case-sensitive toggle check karo।
2. Right side mein **Stats Pill** (`words · min · lines`) verify karo।

### C. Code Block Left-Side Line Numbers Toggle
1. Upar diye gaye kisi bhi code block ke left side mein line numbers (`1, 2, 3...`) check karo।
2. Right-side **Controls** pill (`⚙️`) khol kar **Code → 🔢 Line Numbers** toggle karo — numbers hide/show hone chahiye aur copy karne par sirf pure code copy hona chahiye।

### D. 3-Way Mode (`View | Split | Edit`) & Editor Controls
1. Header ke **Mode** 2.5D slider se **Split** ya **Edit** select karo।
2. Left-side **Editor** pill khol kar **Format** (`B`, `I`, `H1–H3`), **Insert Block** (Table, Mermaid, Math, Callout), **Find & Replace**, aur **Sync Scroll / Word Wrap** test karo।
3. Koi bhi checkbox tick karke Quick Toolbar mein **`💾 Save *`** button (`Ctrl + S`) se save test karo।

### E. Index Scrollspy
* Page ko neeche scroll karte waqt Left-side **Index** panel kholo — current section heading automatically highlight aur scroll honi chahiye।
