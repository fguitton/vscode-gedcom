# vscode-gedcom

<p align="center">
  <img src="images/icon.png" width="96" height="96" alt="GEDCOM Language Logo" />
</p>

<p align="center">
  <b>A comprehensive genealogical IDE for Visual Studio Code.</b><br />
  Interactive family trees, 5-generation circular fan charts, consanguinity & affinity relationship calculation, chronological life timelines, multimedia image previews, real-time plausibility diagnostics, and multi-format support for traditional GEDCOM and modern <b>GEDCOM X (JSON & XML)</b>.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=florianguitton.vscode-gedcom"><img src="https://img.shields.io/visual-studio-marketplace/v/florianguitton.vscode-gedcom?label=VS%20Marketplace&color=007acc" alt="Marketplace" /></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=florianguitton.vscode-gedcom"><img src="https://img.shields.io/visual-studio-marketplace/i/florianguitton.vscode-gedcom?label=Installs&color=success" alt="Installs" /></a>
  <a href="https://github.com/fguitton/vscode-gedcom/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/fguitton/vscode-gedcom/ci.yml?branch=master" alt="Build Status" /></a>
  <a href="https://github.com/fguitton/vscode-gedcom/blob/master/LICENSE"><img src="https://img.shields.io/github/license/fguitton/vscode-gedcom" alt="License" /></a>
</p>

---

GEDCOM files are historically dense with cryptic pointers, undocumented tags, and complex inter-record dependencies. **vscode-gedcom** turns raw genealogical data into an intuitive, visual workspace — complete with deep language intelligence, interactive graph visualizations, multimedia image previews, and strict verification against the FamilySearch GEDCOM and GEDCOM X specifications.

> **GitHub Linguist Grammar:** This extension's grammar powers syntax highlighting for all `.ged` files across [github.com](https://github.com/github-linguist/linguist).

---

## 🌟 Visual Features & Tools

### 🌳 Interactive Family Tree & Kinship Path Highlighting

Draws dynamic generational trees directly in a dedicated side panel. Couples are linked by marriage unions, generations are automatically organized into columns, and children descend naturally from family bars.

![Interactive Family Tree with Relationship Path Highlighting](images/tree-path-highlight.png)

- **Kinship Path Highlighting:** Finding a relationship traces and highlights the exact multi-generational line of descent with glowing golden branches, dimming unrelated relatives.
- **Directional Traversal:** Switch effortlessly between **Ancestors and descendants**, **Ancestors only**, and **Descendants only** in the **Family tree** view.
- **Vector SVG Export:** Export any rendered branch into a standalone SVG with baked theme styles, solid background, and context-aware file naming (`tree-<xref>-<name>.svg`).
- **Interactive Controls:** Smooth pan, zoom-to-fit, recentering, and one-click code navigation back to any individual or family record.

---

### GEDCOM X provenance

Open a local GEDCOM X JSON file and select **Provenance** in the **Graph** panel. Follow a conclusion back to the people recorded in a source, inspect its supporting evidence, or jump to the analysis document. Select a node to locate the original object in the editor.

![Emma Bocock’s birth certificate, extracted records, evidence, conclusions and analysis in the Provenance view](images/gedcomx-provenance.png)

Try the [Emma Bocock example](fixtures/gedcomx/emma-bocock-provenance.json). Her birth certificate names Emma and her parents. The extracted person `P-1` describes what the certificate says. The researcher links a separate person `C-1` to that record as evidence and explains the identification in analysis document `D-1`. Only family relationships add relatives to the tree.

The view labels extracted information and follows evidence links to identify research stages. A conclusion label describes the structure of the research, without certifying that it is correct. The example also uses the optional application extension `researchStage` to explicitly mark a conclusion.

Choose **Family tree** to return to the previous family direction, or **Ancestor fan chart** to explore direct ancestors. The provenance view uses the open JSON file and requires no FamilySearch account.

---

### 🪭 5-Generation Circular Ancestor Fan Chart

Switch the Graph panel to **Ancestor fan chart** for a **$240^\circ$ Radial Fan Chart** to explore direct paternal and maternal lineages at a glance.

![Circular Ancestor Fan Chart](images/fan-chart.png)

- **Ahnentafel Numbering:** Standardized genealogical indexing from the root person ($1$) through parents ($2, 3$), grandparents ($4\text{--}7$), and beyond.
- **Color-Coded Lineages:** Distinct visual styling for paternal and maternal branches with generation rings and empty-slot indicators.
- **Standalone Export:** Export the entire circular fan chart directly to clean vector SVG (`fan-chart-<xref>-<name>.svg`).

---

### 🧭 Relationship & Consanguinity Calculator

Select any two individuals in the file to instantly determine their exact genealogical connection.

![Relationship Calculator Notification](images/relationship.png)

- **Consanguinity (Blood) & Affinity (Marriage):** Accurately computes cousin degrees and removals (e.g. _2nd cousin once removed_), great-aunts/uncles, grand-nephews/nieces (niblings), in-laws, and step-relations.
- **Common Ancestor Resolution:** Identifies the nearest common ancestral couple or person connecting both individuals.
- **Show Path in Tree:** One click dynamically expands the family tree beyond default depth limits and frames the full path between the two relatives.

---

### ⏳ Chronological Life Event Timeline & Media Previews

Inspect a person's life journey in the **Details Panel** with an interactive vertical milestone timeline and multimedia previews.

![Life Event Timeline in Details Panel](images/timeline.png)

- **Computed Event Ages:** Displays exact computed age at every milestone (e.g., `Age 0` at birth, `Age 24` at marriage or birth of first child, `Age 81` at death).
- **Comprehensive Life Events:** Consolidates personal milestones (birth, baptism, residence, census, marriage, occupations, death, burial) and the births of children.
- **Multimedia Image Previews:** Renders high-quality thumbnail previews for attached photographs and records — supporting remote `https://` URLs as well as local relative and absolute paths (`portrait.jpg`, `portrait.png`, `C:\...`, `file://` URIs).
- **Click to Navigate:** Clicking any milestone jumps directly to the corresponding line in the editor.

### Read Notes and Transcriptions in the Details Panel

Notes, source transcriptions, and freeform descriptions start as **Text**. Choose **Markdown** to render CommonMark or **HTML** when the field contains recognized HTML. Previews render formatting and HTTP or HTTPS links, with remote resources omitted.

Choose **Open in Editor as…** on a freeform field to select an installed VS Code language and open the complete text in a new untitled editor with that language's syntax highlighting. The original GEDCOM file stays untouched.

---

## ⚡ Language Intelligence & Verification

### 🔍 Real-Time Diagnostics & Plausibility Validation

Driven by the official FamilySearch GEDCOM specification and registries:

![Genealogical Plausibility Diagnostic](images/plausibility-diagnostic.png)

- **Genealogical Plausibility Checks:** Identifies biological contradictions, including death before birth, implausible parent ages at child birth ($< 12$ or $> 70$), post-mortem births, marriage outside lifespan, and unrecorded deaths for individuals born $> 120$ years ago.
- **Syntax & Structural Validation:** Flags missing tags, invalid cardinality, unrecognized custom tags, and dangling or duplicate `@XREF@` pointers.
- **Multi-Format Awareness:** Automatically adapts validation and intelligence rules for **GEDCOM 7.0**, **GEDCOM X (JSON & XML)**, **GEDCOM 5.5.5**, and **GEDCOM 5.5.1**.

---

### 💡 Automated Quick Fixes & Exporter Repairs

One-click Code Actions (`Ctrl+.` / 💡) to resolve errors, synthesize missing records, and repair corrupted files:

![Dangling Pointer Repair Quick Fix](images/quickfix-dangling-pointer.png)

![Exporter Defect Repair Quick Fix](images/quickfix-exporter-repair.png)

- **Plausibility Quick Fixes:** Swap inverted birth and death dates or automatically insert missing `DEAT` entries.
- **Dangling Pointer Resolutions:** Replace missing pointers with standard `@VOID@` or synthesize a new skeleton `INDI` record.
- **Exporter Defect Batch Repair:** Detects consecutive lines missing level numbers from exporter defects (such as MyHeritage notes) and repairs the entire block in a single click.
- **One-Click GEDCOM 7 Upgrade:** `GEDCOM: Upgrade File to GEDCOM 7.0` updates headers, converts `CONC` to `CONT`, rewrites `RELA` to `ROLE`, collects custom `_TAG` extensions into a standard `HEAD.SCHMA` block, and ensures standard `0 TRLR`.

---

### 🏷️ Inlay Hints & Rich Hovers

- **Pointer Inline Names:** See who or what a pointer references directly at the end of the line (`1 FAMS @F1@` $\rightarrow$ `John Smith + Jane Doe`, `<person1 resource="#KWQS-BB1"/>` $\rightarrow$ `Henry Taylor`).
- **Enumeration Decoders:** Translates opaque codes into plain English (`1 SEX M` $\rightarrow$ `Male`, `2 QUAY 3` $\rightarrow$ `Primary`).
- **Lifespan & Event Ages:** Shows subject age at event lines computed against their birth date (`died age 73`).
- **Smart Hovers:** Rich entity cards for individuals (lifespan, vital birth/death events), source citations, and contributors/agents across GEDCOM and GEDCOM X files.

---

### ⌨️ Navigation, Formatting & Symbols

- **Cross-Record Navigation (<kbd>Ctrl+Click</kbd> / <kbd>F12</kbd>):** Go to Definition and Find All References (<kbd>Shift+Alt+F12</kbd>) across cross-record pointers and resource links in `.ged`, `.json`, and `.xml` files.
- **Workspace Symbol Search (`Ctrl+T` / `Cmd+T`):** Instantly search individuals by name or identifier, families by partner names, sources by title, and repositories.
- **Record Skeletons & Snippets:** Insert compliant boilerplate templates for `indi`, `fam`, `sour`, `repo`, `birt`, `marr`, `deat`, `buri`, `cens`, and `note`.
- **Document Formatting (`Shift+Alt+F`):** Normalizes level indentation, standardizes uppercase tag names, removes blank lines, and trims trailing whitespace.
- **Virtual Indentation:** Visually indents lines according to their level number without altering the underlying file content.

---

## 🛠️ Commands

| Command                   | Title                                             | Description                                                                   |
| :------------------------ | :------------------------------------------------ | :---------------------------------------------------------------------------- |
| `gedcom.findRelationship` | **GEDCOM: Find Relationship Between Individuals** | Computes kinship, common ancestors, and traces the relationship path.         |
| `gedcom.modernize`        | **GEDCOM: Upgrade File to GEDCOM 7.0**            | Automatically upgrades a GEDCOM 5.5.1 file to standard FamilySearch GEDCOM 7. |
| `gedcom.showGraph`        | **GEDCOM: Show Family Tree**                      | Reveals the interactive Family Tree & Fan Chart visualization panel.          |
| `gedcom.showDetails`      | **GEDCOM: Show Details**                          | Reveals the record inspector and chronological life event timeline.           |
| `gedcom.copyReport`       | **GEDCOM: Copy Diagnostics**                      | Copies sanitized environment diagnostics and server state to clipboard.       |
| `gedcom.showLog`          | **GEDCOM: Show Log**                              | Opens the live language server logging stream in the Output panel.            |

---

## ⚙️ Configuration Settings

| Setting                          | Default | Description                                                                                   |
| :------------------------------- | :------ | :-------------------------------------------------------------------------------------------- |
| `gedcom.graph.depth`             | `2`     | Number of generational hops displayed from the selected record.                               |
| `gedcom.graph.includeReferences` | `false` | Include citations, notes, and media records directly in the tree diagram.                     |
| `gedcom.validation.strictness`   | `auto`  | `auto` enforces strict rules on GEDCOM 7 and lenient on 5.5.x.                                |
| `gedcom.inlayHints.pointers`     | `true`  | Show resolved individual/family names at the end of pointer lines.                            |
| `gedcom.inlayHints.values`       | `true`  | Show plain-text descriptions for coded enumerations (`SEX`, `QUAY`, `PEDI`).                  |
| `gedcom.inlayHints.ages`         | `true`  | Show subject ages next to dated events based on their birth record.                           |
| `gedcom.codeLens.enabled`        | `true`  | Show record headers, relation summaries, and quick navigation links above records.            |
| `gedcom.details.imagePreviews`   | `true`  | Render thumbnail previews for remote `https` URLs and local image paths in the Details Panel. |
| `gedcom.details.noteFormat`      | `text`  | Default format for freeform text in Details. Choose `text`, `html`, or `markdown`.            |
| `gedcom.virtualIndent.enabled`   | `false` | Visually indent lines in the editor based on GEDCOM level numbers without modifying the file. |
| `gedcom.virtualIndent.width`     | `2`     | Number of visual columns indented per level.                                                  |

---

## 📦 Installation

Search for **GEDCOM Language** in the VS Code Extensions view, or run:

```bash
ext install florianguitton.vscode-gedcom
```

Works seamlessly on desktop VS Code and in the browser on [vscode.dev](https://vscode.dev) and [github.dev](https://github.dev).

---

## 📜 Supported Standards

- **[FamilySearch GEDCOM 7](https://gedcom.io/specifications/FamilySearchGEDCOMv7.html)** (7.0.18, February 2025) — The active living standard with machine-readable registries.
- **[GEDCOM X (JSON & XML)](https://gedcomx.org/)** — Modern FamilySearch data exchange specifications for JSON and XML datasets.
- **[GEDCOM 5.5.5](https://www.gedcom.org/gedcom.html)** (2019) — UTF-8 strict maintenance specification.
- **[GEDCOM 5.5.1](https://www.gedcom.org/gedcom.html)** (1999) — The historic universal exchange standard.

---

## 🤝 Contributing & Feedback

Contributions, bug reports, and suggestions are warmly welcomed on [GitHub](https://github.com/fguitton/vscode-gedcom). Please refer to [CONTRIBUTING.md](https://github.com/fguitton/vscode-gedcom/blob/master/CONTRIBUTING.md) for development workflows.

Distributed under the [Apache-2.0 License](LICENSE).
