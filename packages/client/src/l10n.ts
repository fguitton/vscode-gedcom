/**
 * Localization helper for the client extension.
 *
 * Provides translation via VS Code's environment language, with full fallback
 * to English when no translation is defined.
 */

const FR_BUNDLE: Record<string, string> = {
  'Open a GEDCOM file to upgrade it to GEDCOM 7.0.':
    'Ouvrez un fichier GEDCOM pour le convertir en GEDCOM 7.0.',
  'File is already aligned with GEDCOM 7.0 (0 changes needed).':
    'Le fichier est déjà conforme à GEDCOM 7.0 (0 modification requise).',
  'Successfully modernized file to GEDCOM 7.0 ({0} modifications applied).':
    'Fichier modernisé avec succès vers GEDCOM 7.0 ({0} modifications appliquées).',
  'Open a GEDCOM file to calculate relationships.':
    'Ouvrez un fichier GEDCOM pour calculer les liens de parenté.',
  'At least two individual records are required to calculate relationships.':
    'Au moins deux fiches individuelles sont requises pour calculer les liens de parenté.',
  'Select the first individual (Person A)': 'Sélectionnez la première personne (Personne A)',
  'Select the second individual to compare with {0}':
    'Sélectionnez la deuxième personne à comparer avec {0}',
  'No genealogical relationship found between {0} and {1}.':
    'Aucun lien de parenté trouvé entre {0} et {1}.',
  'Show Path in Tree': "Afficher le chemin dans l'arbre",
  'This file declares version **{0}** in `HEAD.GEDC.VERS`, which is what its structure is checked against.':
    'Ce fichier déclare la version **{0}** dans `HEAD.GEDC.VERS`, utilisée pour vérifier sa structure.',
  'This file declares no version in `HEAD.GEDC.VERS`, so **{0}** was inferred from the tags it uses. Adding a version to the header will make validation exact.':
    "Ce fichier ne déclare aucune version dans `HEAD.GEDC.VERS`, la version **{0}** a été déduite des balises utilisées. Ajouter une version dans l'en-tête rendra la validation exacte.",
  'This file declares no version in `HEAD.GEDC.VERS`, and its vocabulary was not conclusive either. It is being checked leniently against 5.5.1, the safer assumption for a file of unknown age.':
    "Ce fichier ne déclare aucune version dans `HEAD.GEDC.VERS`, et son vocabulaire n'est pas concluant. Il est validé de manière tolérante selon GEDCOM 5.5.1.",
  'GEDCOM version unknown': 'Version GEDCOM inconnue',
  'No records.': 'Aucune fiche.',
  'Life Timeline': 'Chronologie de vie',
  'Show this event in the editor': "Afficher cet événement dans l'éditeur",
  'Show this line in the editor': "Afficher cette ligne dans l'éditeur",
  'Nothing recorded beyond the relationships in the tree.':
    "Aucune donnée enregistrée au-delà des relations dans l'arbre.",
  'no value': 'aucune valeur',
  Text: 'Texte',
  'Show the characters the file contains': 'Afficher les caractères bruts du fichier',
  HTML: 'HTML',
  'Render the markup, sanitised': 'Rendre le balisage HTML (sécurisé)',
  Markdown: 'Markdown',
  'Render Markdown in the Details panel': 'Afficher le Markdown dans le panneau Détails',
  'Open in Editor as…': 'Ouvrir dans l’éditeur en tant que…',
  'Choose an installed language for a new untitled editor':
    'Choisir un langage installé pour un nouveau document sans titre',
  'Switch to {0} in editor': "Basculer vers {0} dans l'éditeur",
  'This file': 'Ce fichier',
  'Graph controls': 'Commandes du graphe',
  'Graph view': 'Vue du graphe',
  'Family tree': 'Arbre généalogique',
  'Ancestor fan chart': 'Éventail des ascendants',
  'Family tree direction': 'Sens de parcours de l’arbre',
  'Ancestors and descendants': 'Ascendants et descendants',
  'Ancestors only': 'Ascendants uniquement',
  'Descendants only': 'Descendants uniquement',
  Provenance: 'Provenance',
  Information: 'Information',
  Evidence: 'Élément de preuve',
  Hypothesis: 'Hypothèse',
  Conclusion: 'Conclusion',
  Analysis: 'Analyse',
  Citation: 'Citation',
  Sources: 'Sources',
  People: 'Personnes',
  Relationships: 'Relations',
  'Other records': 'Autres fiches',
  Person: 'Personne',
  Relationship: 'Relation',
  Source: 'Source',
  Document: 'Document',
  Event: 'Événement',
  Place: 'Lieu',
  Agent: 'Agent',
  'Extracted persona': 'Personne extraite',
  'Evidence link': 'Lien de preuve',
  'Analysis link': 'Lien vers l’analyse',
  'Document reference': 'Référence au document',
  'Event role': 'Rôle dans l’événement',
  'Media reference': 'Référence au média',
  'Missing target': 'Cible introuvable',
  'Ambiguous target': 'Cible ambiguë',
  'External reference': 'Référence externe',
  'Unexpected target type': 'Type de cible inattendu',
  'Zoom In': 'Zoom avant',
  'Zoom Out': 'Zoom arrière',
  'GEDCOM X provenance graph': 'Graphe de provenance GEDCOM X',
  'No records with provenance in this GEDCOM X document.':
    'Aucune fiche avec provenance dans ce document GEDCOM X.',
  'Open a record or link to locate it in the JSON.':
    'Ouvrez une fiche ou un lien pour le retrouver dans le JSON.',
  'Arrows follow JSON references. A question mark marks unresolved links.':
    'Les flèches suivent les références JSON. Un point d’interrogation indique un lien non résolu.',
  'Provenance links': 'Liens de provenance',
  'Provenance records': 'Fiches de provenance',
  'Clear Highlighted Relationship Path (Esc)':
    'Effacer le chemin de parenté en surbrillance (Échap)',
  'Clear Path': 'Effacer le chemin',
  'Zoom to Fit (Fit all nodes in view)': 'Ajuster à la vue (adapter tous les nœuds)',
  'Reset View (100% Zoom & Recenter)': 'Réinitialiser la vue (zoom 100% & recentrer)',
  'Export graph as SVG': 'Exporter le graphe en SVG',
  'Open a GEDCOM file and place the cursor in a record.':
    'Ouvrez un fichier GEDCOM et placez le curseur sur une fiche.',
  'Open a GEDCOM X file to convert it to GEDCOM 7.0.':
    'Ouvrez un fichier GEDCOM X pour le convertir en GEDCOM 7.0.',
  'Successfully converted GEDCOM X to GEDCOM 7.0.':
    'Fichier GEDCOM X converti avec succès en GEDCOM 7.0.',
  'Open a GEDCOM file to export it to GEDCOM X JSON.':
    "Ouvrez un fichier GEDCOM pour l'exporter en GEDCOM X JSON.",
  'Successfully exported to GEDCOM X JSON.': 'Exporté avec succès en GEDCOM X JSON.',
  'This file is a GEDCOM X JSON document (FamilySearch Platform API).':
    'Ce fichier est un document GEDCOM X JSON (API FamilySearch Platform).',
  'This file is a GEDCOM X XML document (FamilySearch Platform API).':
    'Ce fichier est un document GEDCOM X XML (API FamilySearch Platform).',
};

let explicitLocale: string | undefined;

export function setLocale(locale: string | undefined): void {
  explicitLocale = locale;
}

export function getLanguage(): string {
  if (explicitLocale) return explicitLocale;
  try {
    // In VS Code extension host, `vscode` is available globally or via module loader
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = globalThis as any;
    if (g.vscode?.env?.language) return g.vscode.env.language;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const req = typeof require === 'function' ? require('vscode') : undefined;
    if (req?.env?.language) return req.env.language;
  } catch {
    // Outside VS Code host (e.g. unit tests)
  }
  return 'en';
}

export function isFrench(): boolean {
  return getLanguage().toLowerCase().startsWith('fr');
}

export function t(message: string, ...args: (string | number | null | undefined)[]): string {
  let template = message;
  if (isFrench() && FR_BUNDLE[message]) {
    template = FR_BUNDLE[message]!;
  }
  if (args.length === 0) return template;
  return template.replace(/\{(\d+)\}/g, (_, index) => {
    const i = Number(index);
    return i < args.length ? String(args[i] ?? '') : `{${index}}`;
  });
}

export function getClientBundle(locale?: string): Record<string, string> {
  const lang = locale || getLanguage();
  return lang.toLowerCase().startsWith('fr') ? FR_BUNDLE : {};
}
